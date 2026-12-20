import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ChevronLeft, Download, ExternalLink, FolderOpen, GitFork, Puzzle, RefreshCw, Search, Star, Trash2 } from 'lucide-react';
import { PLUGIN_GITHUB_TOPIC, type InstalledPlugin } from '@boardpond/core';
import { useApp } from '../../store';
import { cx } from '../../lib/format';
import { isTauri } from '../../platform/env';
import { confirmDialog } from '../ui/Confirm';
import { toast } from '../ui/Toast';
import { parsePluginView, pluginViewKey, removePlugin, setPluginEnabled, usePlugins } from '../../plugins/host';
import {
  checkGithubUpdate,
  installFromFolder,
  installFromGithub,
  reloadFromFolder,
  searchCommunity,
  updateFromGithub,
  type CommunityPlugin,
} from '../../plugins/install';
import { setView, useUi } from '../../ui';

const errorText = (err: unknown) => (err as Error)?.message ?? String(err);

async function run<T>(busy: (b: boolean) => void, fn: () => Promise<T>, ok?: (r: T) => string | null) {
  busy(true);
  try {
    const r = await fn();
    const msg = ok?.(r);
    if (msg) toast(msg);
    return r;
  } catch (err) {
    toast(errorText(err), 'error');
    return undefined;
  } finally {
    busy(false);
  }
}

const installedMsg = (p: InstalledPlugin | null) => (p ? `${p.manifest.name} ${p.manifest.version} installed` : null);

export function PluginsView() {
  const [tab, setTab] = useState<'installed' | 'browse'>('installed');
  const installed = usePlugins((s) => s.installed);
  return (
    <div className="page-inner">
      <header className="page-header" data-tauri-drag-region>
        <div className="page-title" data-tauri-drag-region>
          <span className="project-swatch lg plugin-swatch">
            <Puzzle size={16} />
          </span>
          <h1>Plugins</h1>
        </div>
        <div className="page-actions">
          <div className="segmented">
            <button className={cx(tab === 'installed' && 'active')} onClick={() => setTab('installed')}>
              Installed{installed.length ? <span className="seg-count">{installed.length}</span> : null}
            </button>
            <button className={cx(tab === 'browse' && 'active')} onClick={() => setTab('browse')}>
              <GitFork size={14} /> Community
            </button>
          </div>
        </div>
      </header>
      <div className="plugins-scroll">
        <div className="plugins-content">
          <InstallBar />
          {tab === 'installed' ? <InstalledList /> : <Browse />}
        </div>
      </div>
    </div>
  );
}

function InstallBar() {
  const [repo, setRepo] = useState('');
  const [busy, setBusy] = useState(false);
  const fromGithub = async () => {
    if (!repo.trim()) return;
    const r = await run(setBusy, () => installFromGithub(repo), installedMsg);
    if (r) setRepo('');
  };
  return (
    <div className="plugin-install">
      <button className="btn" disabled={busy} onClick={() => void run(setBusy, installFromFolder, installedMsg)}>
        <FolderOpen size={15} /> Install from folder…
      </button>
      <div className="plugin-gh-input">
        <GitFork size={15} className="muted" />
        <input
          placeholder="owner/repo, owner/repo@v1.0.0 or a GitHub URL"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void fromGithub()}
          disabled={busy}
        />
        <button className="btn primary sm" disabled={busy || !repo.trim()} onClick={() => void fromGithub()}>
          {busy ? 'Installing…' : 'Install'}
        </button>
      </div>
    </div>
  );
}

function sourceText(p: InstalledPlugin) {
  if (p.source.kind === 'github') return `github.com/${p.source.repo} @ ${p.source.ref}`;
  if (p.source.kind === 'local') return p.source.path;
  return 'Uploaded folder';
}

function InstalledList() {
  const installed = usePlugins((s) => s.installed);
  const loaded = usePlugins((s) => s.loaded);
  if (!loaded) return null;
  if (!installed.length)
    return (
      <div className="plugins-empty">
        <Puzzle size={28} strokeWidth={1.5} />
        <h3>No plugins yet</h3>
        <p>
          Install one from a folder on this computer, from a GitHub repository, or browse the <b>Community</b> tab. To build your own, start
          from the plugin template.
        </p>
      </div>
    );
  return (
    <div className="plugin-list">
      {[...installed].sort((a, b) => a.manifest.name.localeCompare(b.manifest.name)).map((p) => (
        <PluginRow key={p.manifest.id} plugin={p} />
      ))}
    </div>
  );
}

function PluginRow({ plugin: p }: { plugin: InstalledPlugin }) {
  const status = usePlugins((s) => s.status[p.manifest.id]);
  const views = usePlugins(useShallow((s) => s.views.filter((v) => v.pluginId === p.manifest.id)));
  const [busy, setBusy] = useState(false);
  const [update, setUpdate] = useState<{ version: string; ref: string } | null>(null);
  const m = p.manifest;

  const remove = async () => {
    const ok = await confirmDialog({
      title: `Remove “${m.name}”?`,
      message: 'The plugin and the settings it stored are deleted. Your board data is not touched.',
      confirmLabel: 'Remove plugin',
      danger: true,
    });
    if (ok) await run(setBusy, () => removePlugin(m.id), () => `${m.name} removed`);
  };

  const first = p.enabled ? views[0] : undefined;
  const open = first ? () => setView(pluginViewKey(m.id, first.view.id)) : undefined;

  return (
    <div
      className={cx('plugin-row', !p.enabled && 'disabled', open && 'openable')}
      onClick={open}
      title={open ? `Open ${m.name}` : undefined}
    >
      <span className="plugin-icon">{m.icon || m.name.charAt(0).toUpperCase()}</span>
      <div className="plugin-main">
        <div className="plugin-name">
          {m.name} <span className="muted small">{m.version}</span>
          {status?.state === 'error' && <span className="plugin-badge error">Error</span>}
          {status?.state === 'loading' && <span className="plugin-badge">Starting…</span>}
        </div>
        {m.description && <div className="plugin-desc">{m.description}</div>}
        <div className="plugin-meta muted small">
          {m.author && <span>{m.author} · </span>}
          <span title={sourceText(p)}>{sourceText(p)}</span>
          {m.homepage && (
            <>
              {' · '}
              <a href={m.homepage} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                Homepage
              </a>
            </>
          )}
        </div>
        {status?.state === 'error' && <div className="plugin-error">{status.error}</div>}
        {views.length > 1 && p.enabled && (
          <div className="plugin-views">
            {views.map((v) => (
              <button key={v.view.id} className="btn ghost sm" onClick={(e) => (e.stopPropagation(), setView(pluginViewKey(m.id, v.view.id)))}>
                {v.view.icon ?? m.icon ?? '◧'} {v.view.title}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="plugin-actions" onClick={(e) => e.stopPropagation()}>
        {p.source.kind === 'local' && isTauri && (
          <button className="icon-btn" title="Reload from folder" disabled={busy} onClick={() => void run(setBusy, () => reloadFromFolder(m.id), (r) => (r ? `${m.name} reloaded` : null))}>
            <RefreshCw size={15} />
          </button>
        )}
        {p.source.kind === 'github' &&
          (update ? (
            <button className="btn primary sm" disabled={busy} onClick={() => void run(setBusy, () => updateFromGithub(p, update.ref), (r) => (setUpdate(null), r ? `Updated to ${r.manifest.version}` : null))}>
              <Download size={14} /> Update to {update.version}
            </button>
          ) : (
            <button
              className="icon-btn"
              title="Check for updates"
              disabled={busy}
              onClick={() => void run(setBusy, () => checkGithubUpdate(p), (u) => (u ? (setUpdate(u), null) : `${m.name} is up to date`))}
            >
              <Download size={15} />
            </button>
          ))}
        <button className="icon-btn" title="Remove" disabled={busy} onClick={() => void remove()}>
          <Trash2 size={15} />
        </button>
        <label className="switch" title={p.enabled ? 'Disable' : 'Enable'}>
          <input type="checkbox" checked={p.enabled} disabled={busy} onChange={(e) => void run(setBusy, () => setPluginEnabled(m.id, e.target.checked))} />
          <span />
        </label>
      </div>
    </div>
  );
}

function Browse() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<CommunityPlugin[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [installing, setInstalling] = useState<string | null>(null);
  const installed = usePlugins((s) => s.installed);

  const search = async (query: string) => {
    setBusy(true);
    setError(null);
    try {
      setItems(await searchCommunity(query));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void search('');
  }, []);

  const installedFrom = (repo: string) => installed.find((p) => p.source.kind === 'github' && p.source.repo.toLowerCase() === repo.toLowerCase());

  return (
    <div className="plugin-browse">
      <div className="plugin-search">
        <Search size={15} className="muted" />
        <input placeholder="Search community plugins…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search(q)} />
        <button className="btn sm" disabled={busy} onClick={() => void search(q)}>
          Search
        </button>
      </div>
      <p className="muted small">
        Community plugins are public GitHub repositories with the <code>{PLUGIN_GITHUB_TOPIC}</code> topic. They are not reviewed. Check the code
        before you install.
      </p>
      {error && <div className="plugin-error">{error}</div>}
      {busy && !items && <div className="list-empty">Searching GitHub…</div>}
      {items && !items.length && <div className="list-empty">No plugins found{q ? ` for “${q}”` : ''}. Be the first to publish one!</div>}
      <div className="plugin-list">
        {items?.map((it) => {
          const have = installedFrom(it.repo);
          return (
            <div key={it.repo} className="plugin-row">
              <img className="plugin-icon img" src={it.avatar} alt="" />
              <div className="plugin-main">
                <div className="plugin-name">
                  {it.name}
                  <span className="plugin-stars">
                    <Star size={12} /> {it.stars}
                  </span>
                </div>
                {it.description && <div className="plugin-desc">{it.description}</div>}
                <div className="plugin-meta muted small">
                  {it.repo} ·{' '}
                  <a href={it.url} target="_blank" rel="noreferrer">
                    View on GitHub <ExternalLink size={11} />
                  </a>
                </div>
              </div>
              <div className="plugin-actions">
                {have ? (
                  <span className="muted small">Installed</span>
                ) : (
                  <button
                    className="btn primary sm"
                    disabled={!!installing}
                    onClick={() => void run((b) => setInstalling(b ? it.repo : null), () => installFromGithub(it.repo), installedMsg)}
                  >
                    {installing === it.repo ? 'Installing…' : 'Install'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A plugin's own screen: the plugin renders into a plain DOM element. */
export function PluginViewHost() {
  const view = useUi((s) => s.view);
  const ref = parsePluginView(view);
  const entry = usePlugins((s) => s.views.find((v) => ref && v.pluginId === ref.pluginId && v.view.id === ref.viewId));
  const loaded = usePlugins((s) => s.loaded);
  const status = usePlugins((s) => (ref ? s.status[ref.pluginId] : undefined));
  const activeProjectId = useApp((s) => s.data.settings.activeProjectId);
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!entry || !el.current) return;
    const target = el.current;
    let cleanup: void | (() => void);
    try {
      cleanup = entry.view.mount(target, { activeProjectId });
    } catch (err) {
      console.error(`[plugin:${entry.pluginId}] view failed`, err);
      target.textContent = `This view crashed: ${errorText(err)}`;
    }
    return () => {
      try {
        cleanup?.();
      } catch (err) {
        console.error(err);
      }
      target.replaceChildren();
    };
  }, [entry, activeProjectId]);

  if (!entry) {
    return (
      <div className="page-inner">
        <div className="empty-state">
          <Puzzle size={30} strokeWidth={1.5} />
          <h2>{!loaded || status?.state === 'loading' ? 'Loading plugin…' : 'This plugin view is not available'}</h2>
          <p>{status?.state === 'error' ? status.error : 'The plugin may be disabled or removed.'}</p>
          <button className="btn" onClick={() => setView('plugins')}>
            Manage plugins
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="page-inner">
      <PluginViewHeader pluginId={entry.pluginId} viewId={entry.view.id} />
      <div className="plugins-scroll">
        <div ref={el} className="plugin-view-root" data-plugin={entry.pluginId} />
      </div>
    </div>
  );
}

/** Breadcrumb back to the plugin list, plus tabs when a plugin has several views. */
function PluginViewHeader({ pluginId, viewId }: { pluginId: string; viewId: string }) {
  const plugin = usePlugins((s) => s.installed.find((p) => p.manifest.id === pluginId));
  const views = usePlugins(useShallow((s) => s.views.filter((v) => v.pluginId === pluginId)));
  const m = plugin?.manifest;
  return (
    <header className="page-header plugin-view-header" data-tauri-drag-region>
      <nav className="crumbs" data-tauri-drag-region>
        <button className="crumb-link" onClick={() => setView('plugins')}>
          <ChevronLeft size={15} /> Plugins
        </button>
        <span className="crumb-sep">/</span>
        <span className="crumb-here">
          {m?.icon && <span className="plugin-nav-icon">{m.icon}</span>}
          {m?.name ?? pluginId}
        </span>
      </nav>
      {views.length > 1 && (
        <div className="segmented">
          {views.map((v) => (
            <button key={v.view.id} className={cx(v.view.id === viewId && 'active')} onClick={() => setView(pluginViewKey(pluginId, v.view.id))}>
              {v.view.title}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
