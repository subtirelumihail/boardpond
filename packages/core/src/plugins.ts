/**
 * Plugin manifest + install records. Platform-agnostic: the web/desktop app loads and runs
 * plugins, but the rules for what a valid plugin looks like live here.
 */

/** Bumped when the PluginContext API changes incompatibly. */
export const PLUGIN_API_VERSION = 1;
/** File at the root of a plugin folder / GitHub repo. */
export const PLUGIN_MANIFEST_FILE = 'boardpond-plugin.json';
/** GitHub topic community plugins use, so the app can find them with GitHub search. */
export const PLUGIN_GITHUB_TOPIC = 'boardpond-plugin';
/** Names from before the rename to Boardpond: plugins made then still install. */
export const LEGACY_PLUGIN_MANIFEST_FILE = 'projectboard-plugin.json';
export const LEGACY_PLUGIN_GITHUB_TOPIC = 'projectboard-plugin';

export interface PluginManifest {
  /** Unique, lowercase: letters, digits, dot, dash, underscore. e.g. "google-sync" or "acme.time-tracker" */
  id: string;
  name: string;
  /** Semver, e.g. 1.2.0 */
  version: string;
  /** Path (inside the plugin folder) of the bundled ES module that exports activate(). */
  main: string;
  /** Plugin API version the plugin was written for (currently 1). */
  apiVersion: number;
  description?: string;
  author?: string;
  homepage?: string;
  /** An emoji or 1–2 characters, shown in the plugin list. */
  icon?: string;
  minAppVersion?: string;
}

export type PluginSource =
  | { kind: 'local'; path: string }
  | { kind: 'github'; repo: string; ref: string }
  | { kind: 'upload' };

export interface InstalledPlugin {
  manifest: PluginManifest;
  /** The plugin's bundled JavaScript (ES module). Stored so plugins load offline. */
  code: string;
  enabled: boolean;
  source: PluginSource;
  installedAt: number;
  updatedAt: number;
}

const ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

/** Check a parsed manifest. Returns the clean manifest, or a list of problems. */
export function validateManifest(raw: unknown): { manifest: PluginManifest; errors?: undefined } | { manifest?: undefined; errors: string[] } {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { errors: [`${PLUGIN_MANIFEST_FILE} must be a JSON object`] };
  const r = raw as Record<string, unknown>;
  const str = (k: string, required: boolean) => {
    const v = r[k];
    if (v === undefined || v === null || v === '') {
      if (required) errors.push(`"${k}" is required`);
      return undefined;
    }
    if (typeof v !== 'string') {
      errors.push(`"${k}" must be a string`);
      return undefined;
    }
    return v.trim();
  };
  const id = str('id', true);
  const name = str('name', true);
  const version = str('version', true);
  const main = str('main', true);
  if (id && !ID_RE.test(id)) errors.push('"id" must be 2–64 lowercase letters, digits, ".", "-" or "_"');
  if (version && !SEMVER_RE.test(version)) errors.push('"version" must look like 1.0.0');
  if (main && (main.startsWith('/') || main.split(/[\\/]/).includes('..'))) errors.push('"main" must be a path inside the plugin folder');
  if (main && !/\.m?js$/.test(main)) errors.push('"main" must point to a .js or .mjs file');
  const apiVersion = r.apiVersion;
  if (typeof apiVersion !== 'number') errors.push('"apiVersion" is required (use 1)');
  else if (apiVersion > PLUGIN_API_VERSION) errors.push(`Plugin needs API version ${apiVersion}; this app supports ${PLUGIN_API_VERSION}. Update Boardpond.`);
  const manifest: PluginManifest = {
    id: id ?? '',
    name: name ?? '',
    version: version ?? '',
    main: main ?? '',
    apiVersion: typeof apiVersion === 'number' ? apiVersion : 0,
    description: str('description', false),
    author: str('author', false),
    homepage: str('homepage', false),
    icon: str('icon', false)?.slice(0, 4),
    minAppVersion: str('minAppVersion', false),
  };
  return errors.length ? { errors } : { manifest };
}

/** -1 / 0 / 1 comparison of two semver strings (pre-release tags are ignored). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[-+]/)[0].split('.').map(Number);
  const pb = b.split(/[-+]/)[0].split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** "owner/repo", "owner/repo@v1.2.0" or a github.com URL → parts. */
export function parseGithubRef(input: string): { owner: string; repo: string; ref?: string } | null {
  let s = input.trim().replace(/\.git$/, '');
  s = s.replace(/^https?:\/\/(www\.)?github\.com\//, '');
  let ref: string | undefined;
  const tree = /^([^/]+)\/([^/]+)\/tree\/(.+)$/.exec(s);
  if (tree) return { owner: tree[1], repo: tree[2], ref: tree[3] };
  const at = s.lastIndexOf('@');
  if (at > 0) {
    ref = s.slice(at + 1);
    s = s.slice(0, at);
  }
  const m = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/.exec(s);
  return m ? { owner: m[1], repo: m[2], ref: ref || undefined } : null;
}
