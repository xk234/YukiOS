/**
 * YukiOS Offline Asset Store
 * Path: webos-desktop/src/services/offlineAssetStore.js
 *
 * Priority: OPFS → IndexedDB → (never localStorage for binaries)
 * Used for games, WASM, ROMs, large media – keeps bandwidth low and enables offline.
 */

const DB_NAME = "yukios-offline-assets";
const DB_VERSION = 1;
const STORE = "blobs";
const OPFS_ROOT = "yukios-assets";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key, blob, meta = {}) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put({
      key,
      blob,
      meta: { ...meta, updatedAt: Date.now(), size: blob.size || 0 },
    });
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbKeys() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAllKeys();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function getOpfsDir() {
  if (!navigator.storage || !navigator.storage.getDirectory) return null;
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_ROOT, { create: true });
  } catch {
    return null;
  }
}

async function opfsWrite(key, blob) {
  const dir = await getOpfsDir();
  if (!dir) return false;
  const safe = key.replace(/[^a-zA-Z0-9._-]/g, "_");
  const fh = await dir.getFileHandle(safe, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
  // index in IDB for metadata / listing
  await idbPut(key, new Blob([]), {
    storage: "opfs",
    file: safe,
    size: blob.size,
  });
  return true;
}

async function opfsRead(key) {
  const dir = await getOpfsDir();
  if (!dir) return null;
  const row = await idbGet(key);
  const safe = (row && row.meta && row.meta.file) || key.replace(/[^a-zA-Z0-9._-]/g, "_");
  try {
    const fh = await dir.getFileHandle(safe);
    return await fh.getFile();
  } catch {
    return null;
  }
}

async function opfsDelete(key) {
  const dir = await getOpfsDir();
  const row = await idbGet(key);
  const safe = (row && row.meta && row.meta.file) || key.replace(/[^a-zA-Z0-9._-]+/g, "_");
  if (dir) {
    try {
      await dir.removeEntry(safe);
    } catch {}
  }
  await idbDelete(key);
}

/**
 * Public API
 */
export const offlineAssetStore = {
  /**
   * Store a Blob/File under a stable key.
   * Prefers OPFS; falls back to IDB.
   */
  async put(key, data, meta = {}) {
    const blob =
      data instanceof Blob ? data : new Blob([data], { type: meta.type || "application/octet-stream" });

    try {
      if (await opfsWrite(key, blob)) {
        return { ok: true, storage: "opfs", size: blob.size };
      }
    } catch (e) {
      console.warn("[offlineAssetStore] OPFS write failed, using IDB", e);
    }

    await idbPut(key, blob, { ...meta, storage: "idb" });
    return { ok: true, storage: "idb", size: blob.size };
  },

  /**
   * Read back a Blob, or null if missing.
   */
  async get(key) {
    // Try OPFS first if meta says so
    const row = await idbGet(key);
    if (row && row.meta && row.meta.storage === "opfs") {
      const file = await opfsRead(key);
      if (file) return file;
    }
    if (row && row.blob && row.blob.size > 0) return row.blob;

    // OPFS without meta
    const file = await opfsRead(key);
    if (file) return file;
    return null;
  },

  async has(key) {
    const b = await this.get(key);
    return !!b;
  },

  async delete(key) {
    await opfsDelete(key);
    return true;
  },

  async list() {
    return idbKeys();
  },

  /**
   * Fetch a URL once, store offline, return blob.
   * If already stored, does NOT hit the network.
   */
  async ensure(key, url, opts = {}) {
    const existing = await this.get(key);
    if (existing && !opts.force) {
      return { blob: existing, fromCache: true };
    }

    const res = await fetch(url, { mode: opts.mode || "cors", credentials: "omit" });
    if (!res.ok) throw new Error(`fetch ${url} → ${res.status}`);
    const blob = await res.blob();
    await this.put(key, blob, {
      url,
      type: blob.type,
      ...opts.meta,
    });

    // Also ask SW to cache the URL when possible
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: "PRECACHE_URLS",
          urls: [url],
        });
      }
    } catch {}

    return { blob, fromCache: false };
  },

  /**
   * Object URL helper – remember to revoke when done.
   */
  async getObjectURL(key) {
    const blob = await this.get(key);
    if (!blob) return null;
    return URL.createObjectURL(blob);
  },

  /**
   * Persist permission / estimate
   */
  async persist() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        return await navigator.storage.persist();
      }
    } catch {}
    return false;
  },

  async estimate() {
    try {
      if (navigator.storage && navigator.storage.estimate) {
        return await navigator.storage.estimate();
      }
    } catch {}
    return null;
  },
};

export default offlineAssetStore;
