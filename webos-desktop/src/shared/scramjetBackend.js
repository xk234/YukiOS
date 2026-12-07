import { os, StorageKeys } from "../framework.js";
import { getWispCandidates } from "./wispConfig.js";

let registrationPromise = null;

async function waitForRegistrationActive(registration, timeoutMs = 15000) {
  const worker = registration.installing || registration.waiting;
  if (!worker && registration.active) return registration.active;
  if (!worker) throw new Error("The /sjx/ service worker has no installing, waiting, or active worker.");

  await new Promise((resolve, reject) => {
    let timeoutId = null;
    const finish = () => {
      if (worker.state === "activated" && registration.active) {
        worker.removeEventListener("statechange", onState);
        if (timeoutId !== null) clearTimeout(timeoutId);
        resolve();
      } else if (worker.state === "redundant") {
        worker.removeEventListener("statechange", onState);
        if (timeoutId !== null) clearTimeout(timeoutId);
        reject(new Error("The /sjx/ service worker became redundant before activation."));
      }
    };
    const onState = () => finish();
    worker.addEventListener("statechange", onState);
    finish();
    timeoutId = setTimeout(() => {
      worker.removeEventListener("statechange", onState);
      if (registration.active) resolve();
      else reject(new Error("Timed out waiting for the /sjx/ service worker to activate."));
    }, timeoutMs);
  });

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
  // Explicitly check for a newer worker so an already-active stale /sjx/
  // worker cannot silently keep serving the broken backend after deployment.
  try {
    await registration.update();
  } catch (error) {
    console.warn("[Scramjet] Service worker update check failed:", error);
  }
  const active = await waitForRegistrationActive(registration);
  let candidates = [];
  try { candidates = getWispCandidates(os.storage.get(StorageKeys.wispServer)); } catch {}
  const urls = Array.isArray(candidates) ? candidates : [];
  if (urls.length) {
    // The parent YukiOS document is outside /sjx/ scope, so navigator.serviceWorker.ready
    // would return the root registration, not this backend's registration.
    // Wait for the worker to persist the selected Wisp list before loading /sjx/.
    const channel = new MessageChannel();
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        channel.port1.close();
        reject(new Error("The Scramjet worker did not acknowledge YukiOS Wisp settings."));
      }, 8000);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timeout);
        channel.port1.close();
        if (data?.ok) resolve();
        else reject(new Error(data?.error || "The Scramjet worker rejected YukiOS Wisp settings."));
      };
      try {
        active.postMessage(
          { type: "config", wispurl: urls[0], wispurls: urls, port: channel.port2 },
          [channel.port2],
        );
      } catch (error) {
        clearTimeout(timeout);
        channel.port1.close();
        reject(error);
      }
    });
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
