import { mergeData, normalizeData, STORAGE_KEY, type AppData, type StorageAdapter } from '@boardpond/core';
import { isTauri } from './env';
import { legacyKey, readLegacyIdb } from './legacy';

/** IndexedDB-backed storage for the browser (no 5 MB localStorage cap, images in notes fit). */
function createIndexedDbStorage(): StorageAdapter {
  const DB = 'boardpond';
  const STORE = 'kv';
  let dbPromise: Promise<IDBDatabase> | null = null;
  const open = () =>
    (dbPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  const run = <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
    open().then(
      (db) =>
        new Promise<T>((resolve, reject) => {
          const tx = db.transaction(STORE, mode);
          const req = fn(tx.objectStore(STORE));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = () => reject(tx.error);
        }),
    );

  // Ask the browser not to evict our data under storage pressure.
  void navigator.storage?.persist?.().catch(() => {});

  return {
    async getItem(key) {
      try {
        const v = await run<string | undefined>('readonly', (s) => s.get(key));
        if (v != null) return v;
      } catch {
        /* fall through */
      }
      const local = localStorage.getItem(key);
      if (local != null) return local;
      // Saved before the rename to Boardpond?
      return (await readLegacyIdb<string>('projectboard', STORE, legacyKey(key))) ?? localStorage.getItem(legacyKey(key));
    },
    async setItem(key, value) {
      try {
        await run('readwrite', (s) => s.put(value, key));
      } catch {
        localStorage.setItem(key, value);
      }
    },
  };
}

/** Last file contents this window read or wrote, per file: anything else came from outside (the CLI). */
const known = new Map<string, string>();
const fileFor = (key: string) => key.replace(/[^a-z0-9_-]/gi, '_') + '.json';
const fs = () => import('@tauri-apps/plugin-fs');

const parse = (text: string): AppData => normalizeData(JSON.parse(text));

/** Called when a save had to merge in changes another program wrote meanwhile (so the UI can show them). */
let onSaveMerged: ((data: AppData) => void) | null = null;
export function onDataMergedOnSave(fn: (data: AppData) => void) {
  onSaveMerged = fn;
}

/** Desktop: a plain JSON file in the OS app-data folder. */
function createTauriFileStorage(): StorageAdapter {
  let dirReady = false;
  return {
    async getItem(key) {
      const { exists, readTextFile, BaseDirectory } = await fs();
      const file = fileFor(key);
      if (!(await exists(file, { baseDir: BaseDirectory.AppData }))) return null;
      const text = await readTextFile(file, { baseDir: BaseDirectory.AppData });
      known.set(file, text);
      return text;
    },
    async setItem(key, value) {
      const { mkdir, writeTextFile, rename, BaseDirectory } = await fs();
      const baseDir = BaseDirectory.AppData;
      if (!dirReady) {
        await mkdir('', { baseDir, recursive: true }).catch(() => {});
        dirReady = true;
      }
      const file = fileFor(key);
      // The board file is shared with the CLI / AI agents: hold the common lock while we merge and write.
      const shared = key === STORAGE_KEY;
      const { invoke } = await import('@tauri-apps/api/core');
      const locked = shared ? await invoke<boolean>('data_lock', { name: file }).catch(() => false) : false;
      try {
        // Someone else (the CLI, an AI agent) wrote the board file since we last read or wrote it:
        // merge their changes in instead of overwriting them.
        if (shared && known.has(file)) {
          const { exists, readTextFile } = await fs();
          if (await exists(file, { baseDir })) {
            const disk = await readTextFile(file, { baseDir });
            if (disk !== known.get(file)) {
              try {
                const merged = mergeData(parse(known.get(file)!), parse(value), parse(disk));
                value = JSON.stringify(merged);
                onSaveMerged?.(merged);
              } catch (err) {
                console.error('[boardpond] could not merge outside changes; saving ours', err);
              }
            }
          }
        }
        // Write to a temp file first, then swap, so a crash never leaves a half-written file.
        known.set(file, value);
        await writeTextFile(file + '.app.tmp', value, { baseDir });
        await rename(file + '.app.tmp', file, { oldPathBaseDir: baseDir, newPathBaseDir: baseDir });
      } finally {
        if (locked) await invoke('data_unlock', { name: file }).catch(() => {});
      }
    },
  };
}

/**
 * Desktop only: notice when another program (the `boardpond` CLI, an AI agent)
 * rewrites the data file, and hand the new contents to `onChange`.
 * Polls about once a second and immediately when the window regains focus.
 */
export function watchExternalChanges(key: string, onChange: (text: string, base: string | undefined) => void): () => void {
  if (!isTauri) return () => {};
  const file = fileFor(key);
  let busy = false;
  const check = async () => {
    if (busy) return;
    busy = true;
    try {
      const { exists, readTextFile, BaseDirectory } = await fs();
      if (!(await exists(file, { baseDir: BaseDirectory.AppData }))) return;
      const text = await readTextFile(file, { baseDir: BaseDirectory.AppData });
      if (known.has(file) && text !== known.get(file)) {
        const base = known.get(file);
        known.set(file, text);
        onChange(text, base);
      }
    } catch {
      /* file mid-rename etc. — try again next tick */
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(check, 1000);
  window.addEventListener('focus', check);
  return () => {
    clearInterval(timer);
    window.removeEventListener('focus', check);
  };
}

export function createPlatformStorage(): StorageAdapter {
  return isTauri ? createTauriFileStorage() : createIndexedDbStorage();
}
