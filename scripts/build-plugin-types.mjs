#!/usr/bin/env node
/**
 * Builds one self-contained `boardpond.d.ts` for plugin authors from the app's own sources:
 * the data model (core/types.ts), the store actions (AppState in core/store.ts), the manifest
 * types (core/plugins.ts) and the plugin API (apps/web/src/plugins/api.ts).
 *
 *   node scripts/build-plugin-types.mjs [--out path/to/boardpond.d.ts]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');
const outArg = process.argv.indexOf('--out');
const out = resolve(outArg > 0 ? process.argv[outArg + 1] : resolve(root, 'dist/plugin-types/boardpond.d.ts'));

/** Every `export interface` / `export type` declaration (with its JSDoc), optionally only the named ones. */
function declarations(src, only) {
  const res = [];
  const re = /export (interface|type) (\w+)/g;
  let m;
  while ((m = re.exec(src))) {
    const name = m[2];
    let start = m.index;
    const before = src.slice(0, start).trimEnd();
    if (before.endsWith('*/')) start = before.lastIndexOf('/**');
    let i = m.index;
    let depth = 0;
    let end = -1;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (ch === '{' || ch === '(' || ch === '[') depth++;
      else if (ch === '}' || ch === ')' || ch === ']') {
        depth--;
        if (depth === 0 && m[1] === 'interface') {
          end = i + 1;
          break;
        }
      } else if (ch === ';' && depth === 0 && m[1] === 'type') {
        end = i + 1;
        break;
      }
    }
    re.lastIndex = end;
    if (!only || only.includes(name)) res.push(src.slice(start, end));
  }
  return res.join('\n\n');
}

const types = read('packages/core/src/types.ts');
const store = read('packages/core/src/store.ts');
const plugins = read('packages/core/src/plugins.ts');
const api = read('apps/web/src/plugins/api.ts');
const filters = read('packages/core/src/filters.ts');

const body = `/**
 * Boardpond plugin API: types for \`activate(ctx: PluginContext)\`.
 * Generated from the Boardpond sources by scripts/build-plugin-types.mjs. Do not edit;
 * copy a fresh version when Boardpond's plugin API changes.
 */

/* ----------------------------- data model ----------------------------- */

${declarations(types)}

${declarations(filters, ['EpicProgress'])}

/* ------------------------- store (AppState) ------------------------- */

/** Saving layer used by the store (opaque to plugins). */
export interface StorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

${declarations(store, ['NewProjectInput', 'NewStoryInput', 'NewEpicInput', 'StoryPatch', 'AppState'])}

/* ------------------------------ manifest ------------------------------ */

// Values (types only here): PLUGIN_API_VERSION, PLUGIN_MANIFEST_FILE, PLUGIN_GITHUB_TOPIC
export type PluginApiVersion = 1;

${declarations(plugins)}

/* ----------------------------- plugin API ----------------------------- */

${declarations(api)}
`;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, body);
console.log(`Wrote ${out}`);
