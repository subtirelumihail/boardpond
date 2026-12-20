/*
 * Where attachment bytes live. The data file only lists attachments (name, type, size); the files are kept
 * separately so the board stays small and quick to save:
 *   - desktop: `<app data>/attachments/<id>` (the CLI shows this path, so AI agents can open the file);
 *   - browser: an IndexedDB store.
 */
import { readLegacyIdb } from './legacy';
import { isTauri } from './env';

export const ATTACHMENTS_DIR = 'attachments';
/** Largest file we accept. */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

const fs = () => import('@tauri-apps/plugin-fs');
const safeId = (id: string) => id.replace(/[^a-z0-9-]/gi, '');

/* -------------------------------- browser --------------------------------- */

let dbPromise: Promise<IDBDatabase> | null = null;
const STORE = 'files';
const db = () =>
  (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('boardpond-attachments', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
const idb = <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) =>
  db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const tx = d.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
      }),
  );

/* --------------------------------- shared --------------------------------- */

let dirReady = false;

export async function putAttachment(id: string, blob: Blob): Promise<void> {
  if (isTauri) {
    const { mkdir, writeFile, BaseDirectory } = await fs();
    if (!dirReady) {
      await mkdir(ATTACHMENTS_DIR, { baseDir: BaseDirectory.AppData, recursive: true }).catch(() => {});
      dirReady = true;
    }
    await writeFile(`${ATTACHMENTS_DIR}/${safeId(id)}`, new Uint8Array(await blob.arrayBuffer()), { baseDir: BaseDirectory.AppData });
    return;
  }
  await idb('readwrite', (s) => s.put(blob, id));
}

export async function getAttachment(id: string, type = ''): Promise<Blob | null> {
  try {
    if (isTauri) {
      const { exists, readFile, BaseDirectory } = await fs();
      const path = `${ATTACHMENTS_DIR}/${safeId(id)}`;
      if (!(await exists(path, { baseDir: BaseDirectory.AppData }))) return null;
      const bytes = await readFile(path, { baseDir: BaseDirectory.AppData });
      return new Blob([bytes], { type });
    }
    const b = await idb<Blob | undefined>('readonly', (s) => s.get(id));
    if (b) return b;
    // Attached before the rename to Boardpond: copy it over.
    const old = await readLegacyIdb<Blob>('projectboard-attachments', STORE, id);
    if (old) await idb('readwrite', (s) => s.put(old, id)).catch(() => {});
    return old ?? null;
  } catch {
    return null;
  }
}

async function listAttachmentIds(): Promise<string[]> {
  if (isTauri) {
    const { exists, readDir, BaseDirectory } = await fs();
    if (!(await exists(ATTACHMENTS_DIR, { baseDir: BaseDirectory.AppData }))) return [];
    return (await readDir(ATTACHMENTS_DIR, { baseDir: BaseDirectory.AppData })).filter((e) => e.isFile).map((e) => e.name);
  }
  return (await idb<IDBValidKey[]>('readonly', (s) => s.getAllKeys())).map(String);
}

async function removeAttachment(id: string) {
  if (isTauri) {
    const { remove, BaseDirectory } = await fs();
    await remove(`${ATTACHMENTS_DIR}/${safeId(id)}`, { baseDir: BaseDirectory.AppData }).catch(() => {});
    return;
  }
  await idb('readwrite', (s) => s.delete(id));
}

/**
 * Delete stored files no story points to any more (removed attachments, deleted stories). Run at startup only,
 * so "Undo" of a removal or a delete during the session still finds its file. Copies of a story share files.
 */
export async function cleanUpAttachments(referenced: Set<string>): Promise<number> {
  let n = 0;
  try {
    for (const id of await listAttachmentIds()) {
      if (referenced.has(id)) continue;
      await removeAttachment(id);
      n++;
    }
  } catch (err) {
    console.warn('[boardpond] attachment clean-up skipped', err);
  }
  return n;
}
