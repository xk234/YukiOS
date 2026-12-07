import { os, StorageKeys } from "../framework.js";
import { getWispCandidates } from "./wispConfig.js";

let registrationPromise = null;

export async function ensureScramjetServiceWorker() {
  if (!("serviceWorker" in navigator)) throw new Error("This browser does not support service workers.");
  if (!registrationPromise) {
    registrationPromise = (async () => {
      const registration = await navigator.serviceWorker.register("/sjx/sw.js", {
        scope: "/sjx/",
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;
      return registration;
    })().catch((error) => { registrationPromise = null; throw error; });
  }
  const registration = await registrationPromise;
  const ready = await navigator.serviceWorker.ready;
  const active = registration.active || ready.active;
  if (!active) throw new Error("The /sjx/ service worker did not activate.");
  let candidates = [];
  try { candidates = getWispCandidates(os.storage.get(StorageKeys.wispServer)); } catch {}
  const urls = Array.isArray(candidates) ? candidates : [];
  if (urls.length) active.postMessage({ type: "config", wispurl: urls[0], wispurls: urls });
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
