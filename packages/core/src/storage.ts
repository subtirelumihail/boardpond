/**
 * Minimal async key/value storage contract.
 * - Web: IndexedDB / localStorage
 * - Desktop (Tauri): JSON file in the app data dir
 * - React Native: AsyncStorage / MMKV (same shape)
 */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    async getItem(key) {
      return map.get(key) ?? null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
  };
}
