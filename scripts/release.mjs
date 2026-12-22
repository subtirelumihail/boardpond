#!/usr/bin/env node
/**
 * Prepare a release: `pnpm release 0.2.0`
 *
 * 1. Sets the version in every package.json, tauri.conf.json, Cargo.toml and Cargo.lock.
 * 2. Moves the "Unreleased" changelog entries into a new section for this version.
 * 3. Commits "chore: release v0.2.0" and creates the tag v0.2.0.
 *
 * Nothing is pushed. Run `git push --follow-tags` afterwards: the tag starts the
 * Release workflow, which builds the Mac, Windows and Linux apps.
 *
 * `pnpm release notes 0.2.0` prints that version's changelog section (used by CI).
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = (p) => join(root, p);
const read = (p) => readFileSync(file(p), 'utf8');
const write = (p, s) => writeFileSync(file(p), s);
const fail = (msg) => {
  console.error(`release: ${msg}`);
  process.exit(1);
};

/** The changelog section of one version, without its heading. */
export function notesFor(version, changelog = read('CHANGELOG.md')) {
  const lines = changelog.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && (l.startsWith('## ') || /^\[[^\]]+\]: /.test(l)));
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join('\n').trim();
}

const [cmd, arg] = process.argv.slice(2);

if (cmd === 'notes') {
  const notes = notesFor(arg?.replace(/^v/, ''));
  if (notes === null) fail(`CHANGELOG.md has no section for ${arg}`);
  process.stdout.write(`${notes}\n`);
  process.exit(0);
}

const version = cmd?.replace(/^v/, '');
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) fail('usage: pnpm release <version>   (for example 0.2.0)');
const tag = `v${version}`;

if (execSync('git status --porcelain', { cwd: root }).toString().trim()) fail('commit or stash your changes first');
if (execSync(`git tag -l ${tag}`, { cwd: root }).toString().trim()) fail(`tag ${tag} already exists`);

// Changelog: Unreleased → new version.
const changelog = read('CHANGELOG.md');
const unreleased = notesFor('Unreleased', changelog);
if (unreleased === null) fail('CHANGELOG.md has no "## [Unreleased]" section');
if (!unreleased) fail('nothing under "## [Unreleased]" in CHANGELOG.md: add what changed first');
const today = new Date().toISOString().slice(0, 10);
const prev = changelog.match(/^## \[(\d+\.\d+\.\d+[^\]]*)\]/m)?.[1];
const repo = 'https://github.com/subtirelumihail/boardpond';
let next = changelog.replace('## [Unreleased]', `## [Unreleased]\n\n## [${version}] - ${today}`);
next = next.replace(/^\[Unreleased\]: .*$/m, `[Unreleased]: ${repo}/compare/${tag}...HEAD\n[${version}]: ${prev ? `${repo}/compare/v${prev}...${tag}` : `${repo}/releases/tag/${tag}`}`);
write('CHANGELOG.md', next);

// Versions.
for (const p of ['package.json', 'apps/web/package.json', 'packages/core/package.json', 'packages/cli/package.json']) {
  write(p, read(p).replace(/("version":\s*")[^"]+(")/, `$1${version}$2`));
}
write('apps/web/src-tauri/tauri.conf.json', read('apps/web/src-tauri/tauri.conf.json').replace(/("version":\s*")[^"]+(")/, `$1${version}$2`));
write('apps/web/src-tauri/Cargo.toml', read('apps/web/src-tauri/Cargo.toml').replace(/^version = "[^"]+"/m, `version = "${version}"`));
write('apps/web/src-tauri/Cargo.lock', read('apps/web/src-tauri/Cargo.lock').replace(/(name = "boardpond"\nversion = ")[^"]+(")/, `$1${version}$2`));

execSync(`git add -A && git commit -q -m "chore: release ${tag}" && git tag -a ${tag} -m "${tag}"`, { cwd: root, stdio: 'inherit' });
console.log(`Created ${tag}. Push it with:  git push --follow-tags`);
