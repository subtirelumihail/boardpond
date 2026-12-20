/**
 * Getting plugin code into the app: from a folder on this computer, or from a GitHub repo.
 * Community plugins are GitHub repos tagged with the `boardpond-plugin` topic.
 */
import {
  compareVersions,
  parseGithubRef,
  LEGACY_PLUGIN_GITHUB_TOPIC,
  LEGACY_PLUGIN_MANIFEST_FILE,
  PLUGIN_GITHUB_TOPIC,
  PLUGIN_MANIFEST_FILE,
  validateManifest,
  type InstalledPlugin,
  type PluginManifest,
  type PluginSource,
} from '@boardpond/core';
import { isTauri } from '../platform/env';
import { confirmDialog } from '../components/ui/Confirm';
import { putPlugin, usePlugins } from './host';

export class InstallError extends Error {}

function parseManifest(text: string): PluginManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InstallError(`${PLUGIN_MANIFEST_FILE} is not valid JSON`);
  }
  const r = validateManifest(raw);
  if (r.errors) throw new InstallError(`Invalid ${PLUGIN_MANIFEST_FILE}: ${r.errors.join('; ')}`);
  return r.manifest;
}

/** Plugins get full access, so a new plugin (not an update of one already installed) needs a yes from the user. */
async function confirmTrust(m: PluginManifest, from: string): Promise<boolean> {
  if (usePlugins.getState().installed.some((p) => p.manifest.id === m.id)) return true;
  return confirmDialog({
    title: `Install “${m.name}”?`,
    message:
      `${m.name} ${m.version}${m.author ? ` by ${m.author}` : ''} from ${from}.\n\n` +
      'Plugins run inside Boardpond with full access: they can read, change and delete all your projects, stories and notes, and send data over the internet. Only install plugins you trust.',
    confirmLabel: 'Install plugin',
  });
}

async function install(manifestText: string, code: string, source: PluginSource, from: string): Promise<InstalledPlugin | null> {
  const manifest = parseManifest(manifestText);
  if (!code.trim()) throw new InstallError(`${manifest.main} is empty`);
  if (!(await confirmTrust(manifest, from))) return null;
  return putPlugin({ manifest, code, source });
}

/* ------------------------------ local folder ----------------------------- */

interface FolderRead {
  manifest: string;
  code: string;
  path: string;
}

async function readFolderDesktop(path: string): Promise<FolderRead> {
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke<FolderRead>('plugin_read_folder', { path });
  } catch (err) {
    throw new InstallError(String(err));
  }
}

/** Browser: <input webkitdirectory> gives every file in the folder with a relative path. */
function readFolderBrowser(): Promise<FolderRead | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    input.onchange = async () => {
      try {
        const files = Array.from(input.files ?? []);
        if (!files.length) return resolve(null);
        const rel = (f: File) => f.webkitRelativePath.split('/').slice(1).join('/');
        const mf = files.find((f) => rel(f) === PLUGIN_MANIFEST_FILE) ?? files.find((f) => rel(f) === LEGACY_PLUGIN_MANIFEST_FILE);
        if (!mf) throw new InstallError(`No ${PLUGIN_MANIFEST_FILE} at the top of that folder`);
        const manifest = await mf.text();
        const main = parseManifest(manifest).main.replace(/^\.\//, '');
        const mainFile = files.find((f) => rel(f) === main);
        if (!mainFile) throw new InstallError(`"main" file ${main} not found. Did you build the plugin?`);
        resolve({ manifest, code: await mainFile.text(), path: files[0].webkitRelativePath.split('/')[0] });
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

/** Ask for a folder and install the plugin in it. Returns null if cancelled. */
export async function installFromFolder(): Promise<InstalledPlugin | null> {
  if (isTauri) {
    const { open } = await import('@tauri-apps/plugin-dialog');
    const path = await open({ directory: true, title: 'Choose a plugin folder' });
    if (!path || Array.isArray(path)) return null;
    const r = await readFolderDesktop(path);
    return install(r.manifest, r.code, { kind: 'local', path: r.path }, r.path);
  }
  const r = await readFolderBrowser();
  return r ? install(r.manifest, r.code, { kind: 'upload' }, `folder “${r.path}”`) : null;
}

/** Desktop: read a locally installed plugin again from its folder (for plugin development). */
export async function reloadFromFolder(id: string): Promise<InstalledPlugin | null> {
  const p = usePlugins.getState().installed.find((x) => x.manifest.id === id);
  if (!p || p.source.kind !== 'local') return null;
  const r = await readFolderDesktop(p.source.path);
  const manifest = parseManifest(r.manifest);
  if (manifest.id !== id) throw new InstallError(`The folder now holds plugin "${manifest.id}", not "${id}"`);
  return putPlugin({ manifest, code: r.code, source: p.source });
}

/* --------------------------------- GitHub -------------------------------- */

const GH = 'https://api.github.com';

async function gh<T>(path: string): Promise<T> {
  const res = await fetch(GH + path, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.status === 403 || res.status === 429) throw new InstallError('GitHub rate limit reached. Try again in a minute.');
  if (!res.ok) throw new InstallError(`GitHub: ${res.status} ${res.statusText} (${path})`);
  return res.json() as Promise<T>;
}

async function raw(owner: string, repo: string, ref: string, file: string): Promise<string> {
  const url = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(ref).replace(/%2F/g, '/')}/${file.replace(/^\.\//, '')}`;
  const res = await fetch(url);
  if (res.status === 404) throw new InstallError(`${file} not found in ${owner}/${repo}@${ref}`);
  if (!res.ok) throw new InstallError(`Could not download ${file} (${res.status})`);
  return res.text();
}

/** The ref to install when none is given: latest release tag, else the default branch. */
async function resolveRef(owner: string, repo: string): Promise<string> {
  try {
    const rel = await gh<{ tag_name: string }>(`/repos/${owner}/${repo}/releases/latest`);
    if (rel.tag_name) return rel.tag_name;
  } catch {
    /* no releases */
  }
  const info = await gh<{ default_branch: string }>(`/repos/${owner}/${repo}`);
  return info.default_branch;
}

async function fetchFromGithub(input: string) {
  const ref = parseGithubRef(input);
  if (!ref) throw new InstallError('Enter a GitHub repository like owner/repo, owner/repo@v1.0.0 or its URL');
  const tag = ref.ref ?? (await resolveRef(ref.owner, ref.repo));
  const manifestText = await raw(ref.owner, ref.repo, tag, PLUGIN_MANIFEST_FILE).catch((e) =>
    raw(ref.owner, ref.repo, tag, LEGACY_PLUGIN_MANIFEST_FILE).catch(() => {
      throw e;
    }),
  );
  const manifest = parseManifest(manifestText);
  return { ...ref, tag, manifestText, manifest };
}

export async function installFromGithub(input: string): Promise<InstalledPlugin | null> {
  const r = await fetchFromGithub(input);
  const code = await raw(r.owner, r.repo, r.tag, r.manifest.main);
  const repo = `${r.owner}/${r.repo}`;
  return install(r.manifestText, code, { kind: 'github', repo, ref: r.tag }, `github.com/${repo} (${r.tag})`);
}

/** For a plugin installed from GitHub: the newer version available, if any. */
export async function checkGithubUpdate(p: InstalledPlugin): Promise<{ version: string; ref: string } | null> {
  if (p.source.kind !== 'github') return null;
  const r = await fetchFromGithub(p.source.repo);
  return compareVersions(r.manifest.version, p.manifest.version) > 0 ? { version: r.manifest.version, ref: r.tag } : null;
}

export async function updateFromGithub(p: InstalledPlugin, ref?: string): Promise<InstalledPlugin | null> {
  if (p.source.kind !== 'github') return null;
  const r = await fetchFromGithub(ref ? `${p.source.repo}@${ref}` : p.source.repo);
  if (r.manifest.id !== p.manifest.id) throw new InstallError(`That repo now holds plugin "${r.manifest.id}"`);
  const code = await raw(r.owner, r.repo, r.tag, r.manifest.main);
  return putPlugin({ manifest: r.manifest, code, source: { kind: 'github', repo: p.source.repo, ref: r.tag } });
}

export interface CommunityPlugin {
  repo: string;
  name: string;
  description: string | null;
  stars: number;
  url: string;
  owner: string;
  avatar: string;
  updatedAt: string;
}

/** Public GitHub repos tagged `boardpond-plugin`, most starred first. */
export async function searchCommunity(query = ''): Promise<CommunityPlugin[]> {
  type Item = { full_name: string; name: string; description: string | null; stargazers_count: number; html_url: string; owner: { login: string; avatar_url: string }; pushed_at: string };
  // Plugins tagged before the rename keep the old topic: search both.
  const search = (topic: string) =>
    gh<{ items: Item[] }>(`/search/repositories?q=${encodeURIComponent(`topic:${topic} ${query}`.trim())}&sort=stars&order=desc&per_page=30`);
  const [now, old] = await Promise.all([search(PLUGIN_GITHUB_TOPIC), search(LEGACY_PLUGIN_GITHUB_TOPIC).catch(() => ({ items: [] as Item[] }))]);
  const seen = new Set<string>();
  const items = [...now.items, ...old.items].filter((x) => !seen.has(x.full_name) && seen.add(x.full_name)).sort((a, b) => b.stargazers_count - a.stargazers_count);
  return items.map((x) => ({
    repo: x.full_name,
    name: x.name,
    description: x.description,
    stars: x.stargazers_count,
    url: x.html_url,
    owner: x.owner.login,
    avatar: x.owner.avatar_url,
    updatedAt: x.pushed_at,
  }));
}
