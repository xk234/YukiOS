import { os, StorageKeys } from "../framework.js";
import { getWispCandidates } from "./wispConfig.js";

let registrationPromise = null;

async function waitForRegistrationActive(registration, timeoutMs = 15000) {
  if (registration.active) return registration.active;
  const worker = registration.installing || registration.waiting;
  if (!worker) throw new Error("The /sjx/ service worker has no installing, waiting, or active worker.");

  await new Promise((resolve, reject) => {
    const finish = () => {
      if (worker.state === "activated") {
        worker.removeEventListener("statechange", onState);
        resolve();
      } else if (worker.state === "redundant") {
        worker.removeEventListener("statechange", onState);
        reject(new Error("The /sjx/ service worker became redundant before activation."));
      }
    };
    const onState = () => finish();
    worker.addEventListener("statechange", onState);
    finish();
    setTimeout(() => {
      worker.removeEventListener("statechange", onState);
      if (registration.active) resolve();
      else reject(new Error("Timed out waiting for the /sjx/ service worker to activate."));
    }, timeoutMs);
  });

  if (!registration.active) {
    // Some browsers update registration.active just after the worker's
    // activated state event; yield once before reporting a real failure.
    await Promise.resolve();
  }
  if (!registration.active) throw new Error("The /sjx/ service worker activated without an active registration.");
  return registration.active;
}

export async function ensureScramjetServiceWorker() {
  if (!("serviceWorker" in navigator)) throw new Error("This browser does not support service workers.");
  if (!registrationPromise) {
    registrationPromise = (async () => {
      const registration = await navigator.serviceWorker.register("/sjx/sw.js", {
        scope: "/sjx/",
        updateViaCache: "none",
      });
      await waitForRegistrationActive(registration);
      return registration;
    })().catch((error) => { registrationPromise = null; throw error; });
  }
  const registration = await registrationPromise;
  const active = await waitForRegistrationActive(registration);
  let candidates = [];
  try { candidates = getWispCandidates(os.storage.get(StorageKeys.wispServer)); } catch {}
  const urls = Array.isArray(candidates) ? candidates : [];
  if (urls.length) {
    // The parent YukiOS document is outside /sjx/ scope, so navigator.serviceWorker.ready
    // would return the root registration, not this backend's registration.
    active.postMessage({ type: "config", wispurl: urls[0], wispurls: urls });
  }
  return registration;
}

function encodeScramjetTarget(target) {
  try {
    if (localStorage.getItem("scramjet_url_shuffling") === "true") {
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
      const shuffled = localStorage.getItem("scramjet_url_shuffle_alphabet") || "";
      if (
        shuffled.length === alphabet.length &&
        new Set(shuffled).size === alphabet.length &&
        [...shuffled].every((character) => alphabet.includes(character))
      ) {
        const bytes = new TextEncoder().encode(target);
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const base64 = btoa(binary).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
        return base64.replace(/[A-Za-z0-9_-]/g, (character) => shuffled[alphabet.indexOf(character)]);
      }
    }
  } catch {}
  return encodeURIComponent(target);
}

export function getScramjetUrl(rawUrl) {
  const target = String(rawUrl || "").trim();
  const parsed = new URL(target);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("Scramjet can only proxy HTTP and HTTPS URLs.");
  return new URL("/sjx/" + encodeScramjetTarget(target), window.location.origin).href;
}
