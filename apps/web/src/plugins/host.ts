/**
 * Plugin runtime: keeps the list of installed plugins, loads their code as ES modules,
 * calls activate()/deactivate(), and tracks what each plugin registered (views, menu items).
 */
import { blocksToMarkdown, markdownToBlocks } from '../lib/markdown';
import { openExternal } from '../platform/links';
import { getAttachment, putAttachment } from '../platform/attachments';
import { create } from 'zustand';
import * as core from '@boardpond/core';
import { PLUGIN_API_VERSION, type InstalledPlugin } from '@boardpond/core';
import { appStore } from '../store';
import { setView, useUi, type View } from '../ui';
import { createPlatformStorage } from '../platform/storage';
import { isTauri } from '../platform/env';
import { toast } from '../components/ui/Toast';
import { confirmDialog } from '../components/ui/Confirm';
import pkg from '../../package.json';
import type { Disposable, HostAPI, OAuthLoopback, PluginContext, PluginModule, PluginView, ProjectBadge, StoryField, StoryMenuItem, SyncButtonSpec, SyncButtonState } from './api';

export const APP_VERSION: string = pkg.version;
const REGISTRY_KEY = 'boardpond:plugins';
const dataKey = (id: string) => `boardpond:plugin-data:${id}`;

export type PluginStatus = { state: 'active' | 'disabled' | 'loading' } | { state: 'error'; error: string };

interface PluginsState {
  loaded: boolean;
  installed: InstalledPlugin[];
  status: Record<string, PluginStatus>;
  views: { pluginId: string; view: PluginView }[];
  storyMenu: { pluginId: string; item: StoryMenuItem }[];
  syncButtons: SyncButtonEntry[];
  badges: (ProjectBadge & { pluginId: string })[];
  fields: (StoryField & { pluginId: string })[];
}

export interface SyncButtonEntry {
  key: number;
  pluginId: string;
  spec: SyncButtonSpec;
  state: SyncButtonState;
}
let syncButtonKey = 0;

export const usePlugins = create<PluginsState>(() => ({ loaded: false, installed: [], status: {}, views: [], storyMenu: [], syncButtons: [], badges: [], fields: [] }));

const storage = createPlatformStorage();
const pluginData = new Map<string, Record<string, unknown>>();
const running = new Map<string, { mod: PluginModule; disposables: Disposable[] }>();

const setStatus = (id: string, status: PluginStatus) => usePlugins.setState((s) => ({ status: { ...s.status, [id]: status } }));

/* ------------------------------ persistence ------------------------------ */

async function saveRegistry() {
  await storage.setItem(REGISTRY_KEY, JSON.stringify(usePlugins.getState().installed));
}

async function loadPluginData(id: string) {
  if (pluginData.has(id)) return pluginData.get(id)!;
  let data: Record<string, unknown> = {};
  try {
    const raw = await storage.getItem(dataKey(id));
    if (raw) data = JSON.parse(raw);
  } catch {
    /* start empty */
  }
  pluginData.set(id, data);
  return data;
}

async function savePluginData(id: string) {
  await storage.setItem(dataKey(id), JSON.stringify(pluginData.get(id) ?? {}));
}

/* -------------------------------- views ---------------------------------- */

export const pluginViewKey = (pluginId: string, viewId: string): View => `plugin:${pluginId}/${viewId}`;

export function parsePluginView(view: View): { pluginId: string; viewId: string } | null {
  const m = /^plugin:([^/]+)\/(.+)$/.exec(view);
  return m ? { pluginId: m[1], viewId: m[2] } : null;
}

/* --------------------------------- host ---------------------------------- */

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

const host: HostAPI = {
  platform: isTauri ? 'desktop' : 'web',
  appVersion: APP_VERSION,
  openExternal,
  async oauthLoopback(): Promise<OAuthLoopback> {
    if (!isTauri) throw new Error('Sign-in through the system browser is only available in the desktop app');
    const port = await invoke<number>('oauth_listen');
    return {
      redirectUri: `http://127.0.0.1:${port}`,
      async wait(timeoutSeconds = 300) {
        const target = await invoke<string>('oauth_wait', { port, timeoutSecs: timeoutSeconds });
        const q = target.includes('?') ? target.slice(target.indexOf('?') + 1) : '';
        return Object.fromEntries(new URLSearchParams(q));
      },
      cancel() {
        void invoke('oauth_cancel', { port });
      },
    };
  },
};

function createContext(plugin: InstalledPlugin, disposables: Disposable[]): PluginContext {
  const id = plugin.manifest.id;
  const data = pluginData.get(id)!;
  const track = (fn: Disposable): Disposable => {
    let done = false;
    const once = () => {
      if (done) return;
      done = true;
      fn();
    };
    disposables.push(once);
    return once;
  };
  return {
    manifest: plugin.manifest,
    apiVersion: PLUGIN_API_VERSION,
    app: {
      store: appStore,
      ui: useUi as unknown as PluginContext['app']['ui'],
      core: core as unknown as Record<string, unknown>,
    },
    markdown: {
      fromBlocks: (blocks) => blocksToMarkdown(blocks).trim(),
      toBlocks: (md) => markdownToBlocks(md) as unknown[],
    },
    attachments: {
      get: (aid, type) => getAttachment(aid, type),
      put: (aid, data) => putAttachment(aid, data),
    },
    ui: {
      registerView(view) {
        const entry = { pluginId: id, view };
        usePlugins.setState((s) => ({ views: [...s.views.filter((v) => !(v.pluginId === id && v.view.id === view.id)), entry] }));
        return track(() => usePlugins.setState((s) => ({ views: s.views.filter((v) => v !== entry) })));
      },
      registerStoryMenuItem(item) {
        const entry = { pluginId: id, item };
        usePlugins.setState((s) => ({ storyMenu: [...s.storyMenu, entry] }));
        return track(() => usePlugins.setState((s) => ({ storyMenu: s.storyMenu.filter((x) => x !== entry) })));
      },
      registerSyncButton(spec) {
        const key = ++syncButtonKey;
        const entry: SyncButtonEntry = { key, pluginId: id, spec, state: { hidden: true, outgoing: 0, incoming: 0, lastSync: null } };
        usePlugins.setState((s) => ({ syncButtons: [...s.syncButtons, entry] }));
        const dispose = track(() => usePlugins.setState((s) => ({ syncButtons: s.syncButtons.filter((x) => x.key !== key) })));
        return {
          update(state) {
            usePlugins.setState((s) => ({ syncButtons: s.syncButtons.map((x) => (x.key === key ? { ...x, state: { ...state } } : x)) }));
          },
          dispose,
        };
      },
      setProjectBadges(badges) {
        const mine = badges.map((b) => ({ projectId: String(b.projectId), icon: b.icon, title: String(b.title ?? ''), pluginId: id }));
        usePlugins.setState((s) => ({ badges: [...s.badges.filter((x) => x.pluginId !== id), ...mine] }));
      },
      setStoryFields(fields) {
        const mine = (Array.isArray(fields) ? fields : [])
          .filter((f) => f && f.storyId && f.label)
          .map((f) => ({ storyId: String(f.storyId), label: String(f.label), text: String(f.text ?? ''), ...(f.url && /^https?:\/\//.test(String(f.url)) ? { url: String(f.url) } : {}), ...(f.icon ? { icon: f.icon } : {}), pluginId: id }));
        usePlugins.setState((s) => ({ fields: [...s.fields.filter((x) => x.pluginId !== id), ...mine] }));
      },
      showView(viewId) {
        setView(pluginViewKey(id, viewId));
      },
      openStory(storyId) {
        setView('board');
        useUi.setState({ openStoryId: storyId, selectedStoryIds: [] });
      },
      toast: (text, tone) => toast(text, tone),
      confirm: (opts) => confirmDialog(opts),
    },
    storage: {
      get: <T,>(key: string) => data[key] as T | undefined,
      async set(key, value) {
        data[key] = value;
        await savePluginData(id);
      },
      async delete(key) {
        delete data[key];
        await savePluginData(id);
      },
      all: () => ({ ...data }),
    },
    host,
    onDispose(fn) {
      track(fn);
    },
    log: (...args) => console.log(`[plugin:${id}]`, ...args),
  };
}

/* ------------------------------- lifecycle ------------------------------- */

async function importCode(code: string): Promise<PluginModule> {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  try {
    const mod = (await import(/* @vite-ignore */ url)) as Partial<PluginModule> & { default?: Partial<PluginModule> };
    const m = typeof mod.activate === 'function' ? mod : mod.default;
    if (!m || typeof m.activate !== 'function') throw new Error('The plugin does not export an activate() function');
    return m as PluginModule;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function activatePlugin(id: string) {
  if (running.has(id)) return;
  const plugin = usePlugins.getState().installed.find((p) => p.manifest.id === id);
  if (!plugin) return;
  setStatus(id, { state: 'loading' });
  const disposables: Disposable[] = [];
  try {
    await loadPluginData(id);
    const mod = await importCode(plugin.code);
    running.set(id, { mod, disposables });
    await mod.activate(createContext(plugin, disposables));
    setStatus(id, { state: 'active' });
  } catch (err) {
    running.delete(id);
    runDisposables(id, disposables);
    const error = (err as Error)?.message ?? String(err);
    console.error(`[plugin:${id}] failed to activate`, err);
    setStatus(id, { state: 'error', error });
    toast(`Plugin “${plugin.manifest.name}” failed to start: ${error}`, 'error');
  }
}

function runDisposables(id: string, disposables: Disposable[]) {
  for (const fn of [...disposables].reverse()) {
    try {
      fn();
    } catch (err) {
      console.error(`[plugin:${id}] error while cleaning up`, err);
    }
  }
}

export async function deactivatePlugin(id: string, state: PluginStatus = { state: 'disabled' }) {
  const r = running.get(id);
  running.delete(id);
  if (r) {
    try {
      await r.mod.deactivate?.();
    } catch (err) {
      console.error(`[plugin:${id}] deactivate() failed`, err);
    }
    runDisposables(id, r.disposables);
  }
  // Anything left over (registered outside track) is dropped too.
  usePlugins.setState((s) => ({ views: s.views.filter((v) => v.pluginId !== id), storyMenu: s.storyMenu.filter((x) => x.pluginId !== id), syncButtons: s.syncButtons.filter((x) => x.pluginId !== id), badges: s.badges.filter((x) => x.pluginId !== id), fields: s.fields.filter((x) => x.pluginId !== id) }));
  const ui = useUi.getState();
  const open = parsePluginView(ui.view);
  if (open?.pluginId === id) setView('plugins');
  setStatus(id, state);
}

export async function setPluginEnabled(id: string, enabled: boolean) {
  usePlugins.setState((s) => ({ installed: s.installed.map((p) => (p.manifest.id === id ? { ...p, enabled } : p)) }));
  await saveRegistry();
  if (enabled) await activatePlugin(id);
  else await deactivatePlugin(id);
}

/** Add or replace a plugin (same id = update). Keeps its enabled flag and stored data. */
export async function putPlugin(next: Omit<InstalledPlugin, 'installedAt' | 'updatedAt' | 'enabled'> & { enabled?: boolean }) {
  const id = next.manifest.id;
  const prev = usePlugins.getState().installed.find((p) => p.manifest.id === id);
  const t = Date.now();
  const record: InstalledPlugin = {
    ...next,
    enabled: next.enabled ?? prev?.enabled ?? true,
    installedAt: prev?.installedAt ?? t,
    updatedAt: t,
  };
  if (running.has(id)) await deactivatePlugin(id);
  usePlugins.setState((s) => ({ installed: [...s.installed.filter((p) => p.manifest.id !== id), record] }));
  await saveRegistry();
  if (record.enabled) await activatePlugin(id);
  else setStatus(id, { state: 'disabled' });
  return record;
}

export async function removePlugin(id: string, opts: { keepData?: boolean } = {}) {
  await deactivatePlugin(id);
  usePlugins.setState((s) => {
    const status = { ...s.status };
    delete status[id];
    return { installed: s.installed.filter((p) => p.manifest.id !== id), status };
  });
  await saveRegistry();
  if (!opts.keepData) {
    pluginData.delete(id);
    await storage.setItem(dataKey(id), '{}');
  }
}

/** Load the registry and start enabled plugins. Called once after the board data is loaded. */
export async function initPlugins() {
  if (usePlugins.getState().loaded) return;
  let installed: InstalledPlugin[] = [];
  try {
    const raw = await storage.getItem(REGISTRY_KEY);
    if (raw) installed = JSON.parse(raw);
  } catch (err) {
    console.error('[boardpond] could not read the plugin list', err);
  }
  usePlugins.setState({
    loaded: true,
    installed,
    status: Object.fromEntries(installed.map((p) => [p.manifest.id, { state: p.enabled ? 'loading' : 'disabled' } as PluginStatus])),
  });
  // One failing plugin must not stop the others.
  await Promise.all(installed.filter((p) => p.enabled).map((p) => activatePlugin(p.manifest.id)));
}

// Dev-only handle for debugging / automated UI checks (like window.__pb for the board store).
if (import.meta.env.DEV) (window as unknown as { __pbPlugins: unknown }).__pbPlugins = { usePlugins, putPlugin, removePlugin, setPluginEnabled };
