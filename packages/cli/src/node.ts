/** Development entry: `pnpm cli …` (Node.js). Users get the same CLI inside the app's executable. */
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { runCli } from './cli';
import { setHost } from './host';
import { runMcp } from './mcp';

let stdinLines: string[] | null = null;

setHost({
  platform: process.platform,
  env: (n) => process.env[n],
  readFile: (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null),
  writeFileAtomic(p, text) {
    mkdirSync(dirname(p), { recursive: true });
    const tmp = `${p}.${process.pid}.tmp`;
    writeFileSync(tmp, text, 'utf8');
    renameSync(tmp, p);
  },
  // Same protocol as lock_file in apps/web/src-tauri/src/cli.rs.
  lock(p) {
    const lock = p + '.lock';
    mkdirSync(dirname(p), { recursive: true });
    const start = Date.now();
    for (;;) {
      try {
        closeSync(openSync(lock, 'wx'));
        return true;
      } catch {
        try {
          if (Date.now() - statSync(lock).mtimeMs > 10_000) {
            rmSync(lock, { force: true });
            continue;
          }
        } catch {
          continue; // released meanwhile
        }
        if (Date.now() - start > 5000) return false;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15);
      }
    }
  },
  unlock(p) {
    rmSync(p + '.lock', { force: true });
  },
  readStdin: () => readFileSync(0, 'utf8'),
  readLine() {
    // Simple, blocking line reader good enough for the dev build.
    stdinLines ??= readFileSync(0, 'utf8').split('\n');
    return stdinLines.length ? stdinLines.shift()! : null;
  },
  out: (t) => void process.stdout.write(t),
  err: (t) => void process.stderr.write(t),
});

const argv = process.argv.slice(2);
(argv[0] === 'mcp' ? runMcp() : runCli(argv)).then((code) => process.exit(code));
