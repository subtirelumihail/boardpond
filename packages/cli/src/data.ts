import type { StorageAdapter } from '@boardpond/core';
import { host } from './host';

/** Must match `identifier` in apps/web/src-tauri/tauri.conf.json. */
const APP_ID = 'app.boardpond.desktop';
/** The desktop app stores key `boardpond:data` as `boardpond_data.json`. */
const FILE_NAME = 'boardpond_data.json';
/** Before the rename to Boardpond. The app moves this data on its first launch; until then we use it. */
const OLD_APP_ID = 'app.projectboard.desktop';
const OLD_FILE_NAME = 'projectboard_data.json';

const join = (...parts: string[]) => parts.join(host().platform === 'win32' ? '\\' : '/');

/** Same folder Tauri uses for BaseDirectory.AppData on each OS. */
export function defaultDataFile(): string {
  const file = dataFileIn(APP_ID, FILE_NAME);
  if (host().readFile(file) != null) return file;
  const old = dataFileIn(OLD_APP_ID, OLD_FILE_NAME);
  return host().readFile(old) != null ? old : file;
}

function dataFileIn(appId: string, fileName: string): string {
  const h = host();
  const home = h.env('HOME') ?? h.env('USERPROFILE') ?? '';
  let base: string;
  if (h.platform === 'darwin') base = join(home, 'Library', 'Application Support');
  else if (h.platform === 'win32') base = h.env('APPDATA') ?? join(home, 'AppData', 'Roaming');
  else base = h.env('XDG_DATA_HOME') ?? join(home, '.local', 'share');
  return join(base, appId, fileName);
}

export function resolveDataFile(flag?: string): string {
  return flag || host().env('BOARDPOND_DATA') || host().env('PROJECTBOARD_DATA') || defaultDataFile();
}

/**
 * Read-only StorageAdapter for loading. The store's own (debounced) saves are ignored: the CLI saves
 * once, explicitly, after a command finished without errors, so the file never gets a half-applied change.
 */
/** The file contents the CLI loaded, so a save can tell whether someone else wrote in between. */
export const loaded = { text: null as string | null };

export function fileStorage(file: string): StorageAdapter {
  return {
    async getItem() {
      loaded.text = host().readFile(file);
      return loaded.text;
    },
    async setItem() {},
  };
}
