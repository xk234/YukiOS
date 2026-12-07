// YukiOS delegates Scramjet navigation to the standalone PenguinProxy
// deployment. Its service worker is scoped to PenguinProxy's own /scramjet/ origin.
const PENGUIN_PROXY_ORIGIN = "https://penguin-yuki-xk.pages.dev";

export async function ensureScramjetServiceWorker() {
  const controllerUrl = PENGUIN_PROXY_ORIGIN + "/scramjet/";
  try {
    await fetch(controllerUrl, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
    });
  } catch (error) {
    throw new Error(
      "PenguinProxy could not be reached. Check https://penguin-yuki-xk.pages.dev/ and try again: " +
      (error?.message || String(error)),
    );
  }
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
        const base64 = btoa(binary).replace(/=+$/, "").replace(/\\+/g, "-").replace(/\\//g, "_");
        return base64.replace(/[A-Za-z0-9_-]/g, (character) => shuffled[alphabet.indexOf(character)]);
      }
    }
  } catch {}
  return encodeURIComponent(target);
}

export function getScramjetUrl(rawUrl) {
  const target = String(rawUrl || "").trim();
  const parsed = new URL(target);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Scramjet can only proxy HTTP and HTTPS URLs.");
  }
  return PENGUIN_PROXY_ORIGIN + "/scramjet/" + encodeScramjetTarget(target);
}
