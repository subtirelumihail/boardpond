/**
 * Everything the CLI needs from the outside world. Two implementations:
 *  - node.ts      (development: `pnpm cli …`)
 *  - embedded.ts  (shipped: runs inside the desktop app's own executable, no Node.js needed)
 */
export interface Host {
  platform: 'darwin' | 'win32' | 'linux' | string;
  env(name: string): string | undefined;
  readFile(path: string): string | null;
  /** Write via a temp file + rename, creating parent folders. */
  writeFileAtomic(path: string, text: string): void;
  /** Take the cross-process lock for a data file (`<file>.lock`); false if it stayed busy (~5 s). */
  lock(path: string): boolean;
  unlock(path: string): void;
  /** All of stdin (for `--description -`). */
  readStdin(): string;
  /** One line of stdin without the newline, or null at end of input (MCP server). */
  readLine(): string | null;
  out(text: string): void;
  err(text: string): void;
}

let current: Host | null = null;
export const setHost = (h: Host) => {
  current = h;
};
export const host = (): Host => {
  if (!current) throw new Error('host not set');
  return current;
};
