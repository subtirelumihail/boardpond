/**
 * Browser storage from before the rename to Boardpond (ProjectBoard). New storage starts empty, so reads
 * fall back to the old databases / keys; the next save writes the new ones. Nothing old is deleted.
 */
export const legacyKey = (key: string) => key.replace(/^boardpond:/, 'projectboard:');

/** One value from an old IndexedDB database, without creating it when it doesn't exist. */
export async function readLegacyIdb<T>(dbName: string, store: string, key: string): Promise<T | undefined> {
  try {
    const dbs = await indexedDB.databases?.();
    if (dbs && !dbs.some((d) => d.name === dbName)) return undefined;
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(dbName);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      if (!db.objectStoreNames.contains(store)) return undefined;
      return await new Promise<T | undefined>((resolve, reject) => {
        const req = db.transaction(store, 'readonly').objectStore(store).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      });
    } finally {
      db.close();
    }
  } catch {
    return undefined;
  }
}
