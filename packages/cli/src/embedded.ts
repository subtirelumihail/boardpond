/**
 * Shipped entry: evaluated by the QuickJS engine inside the desktop app's executable
 * (apps/web/src-tauri/src/cli.rs) when it's started with arguments. That side provides `__pbHost`.
 */
import { runCli } from './cli';
import { setHost, type Host } from './host';
import { runMcp } from './mcp';

interface NativeHost extends Omit<Host, 'env'> {
  args: string[];
  env(name: string): string | null | undefined;
  done(code: number): void;
}
const g = globalThis as unknown as Record<string, unknown> & { __pbHost: NativeHost };
const native = g.__pbHost;

// QuickJS is a bare engine: add the few globals our code uses.
let timerSeq = 0;
const timers = new Set<number>();
g.setTimeout = (fn: (...a: unknown[]) => void, _ms?: number, ...a: unknown[]) => {
  const id = ++timerSeq;
  timers.add(id);
  void Promise.resolve().then(() => timers.delete(id) && fn(...a));
  return id;
};
g.clearTimeout = (id: number) => void timers.delete(id);
g.console = {
  log: (...a: unknown[]) => native.err(a.map(String).join(' ') + '\n'),
  warn: (...a: unknown[]) => native.err(a.map(String).join(' ') + '\n'),
  error: (...a: unknown[]) => native.err(a.map(String).join(' ') + '\n'),
};
g.crypto ??= {
  randomUUID: () =>
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
      const r = (Math.random() * 16) | 0;
      return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    }),
};

setHost({
  platform: native.platform,
  env: (n) => native.env(n) ?? undefined,
  // Rust's Option::None arrives as `undefined`: normalise to null.
  readFile: (p) => native.readFile(p) ?? null,
  writeFileAtomic: (p, t) => {
    const error = native.writeFileAtomic(p, t) as unknown as string | null | undefined;
    if (error) throw new Error(error);
  },
  lock: (p) => !!native.lock(p),
  unlock: (p) => native.unlock(p),
  readStdin: () => native.readStdin(),
  readLine: () => native.readLine() ?? null,
  out: (t) => native.out(t),
  err: (t) => native.err(t),
});

const argv = native.args;
(argv[0] === 'mcp' ? runMcp() : runCli(argv)).then(
  (code) => native.done(code),
  (err) => {
    native.err(`error: ${(err as Error)?.stack ?? String(err)}\n`);
    native.done(1);
  },
);
