import { useEffect, useState } from 'react';
import { Check, ChevronsUpDown, Copy, Minus, Pencil, Plus, Search, Settings, Square, Trash2, X } from 'lucide-react';
import { sortByOrder, type Project } from '@boardpond/core';
import { actions, useActiveProject, useAppShallow } from '../store';
import { openProjectSettings, useUi } from '../ui';
import { cx } from '../lib/format';
import { isMac, isTauri, isWindows } from '../platform/env';
import { confirmDialog } from './ui/Confirm';
import { contextMenu, type MenuSpec } from './ui/ContextMenu';
import { MenuItem, MenuSeparator, Popover } from './ui/Popover';
import { ProjectBadges } from './ProjectBadges';

async function deleteProject(p: Project) {
  const ok = await confirmDialog({
    title: `Delete “${p.name}”?`,
    message: 'All stories, epics and notes in this project will be permanently deleted. This cannot be undone.',
    confirmLabel: 'Delete project',
    danger: true,
  });
  if (ok) actions().deleteProject(p.id);
}

/** What a project switch resets: open story / note / epic belong to the old project. */
function switchTo(id: string) {
  actions().setActiveProject(id);
  useUi.setState({ openStoryId: null, openNoteId: null, openEpicId: null, selectedStoryIds: [] });
}

function projectMenu(p: Project): MenuSpec[] {
  return [
    { label: 'Switch to project', onSelect: () => switchTo(p.id) },
    { label: 'Project settings', icon: <Pencil size={14} />, onSelect: () => openProjectSettings(p.id) },
    { type: 'separator' },
    { label: 'Delete project', icon: <Trash2 size={14} />, danger: true, onSelect: () => void deleteProject(p) },
  ];
}

/** The one place to pick the project: the top of the sidebar. Every view (board, epics, notes) follows it. */
export function ProjectSwitcher() {
  const project = useActiveProject();
  const projects = useAppShallow((s) => sortByOrder(s.data.projects));
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const list = t ? projects.filter((p) => `${p.name} ${p.key}`.toLowerCase().includes(t)) : projects;

  return (
    <Popover
      width={290}
      trigger={({ toggle, ref, open }) => (
        <button ref={ref} className={cx('project-switch', open && 'open')} onClick={() => (setQ(''), toggle())} title="Switch project">
          {project ? (
            <>
              <span className="project-swatch md" style={{ background: project.color }}>
                {project.name.charAt(0).toUpperCase()}
              </span>
              <span className="project-switch-text">
                <span className="project-switch-name-row">
                  <span className="project-switch-name">{project.name}</span>
                  <ProjectBadges projectId={project.id} />
                </span>
                <span className="project-switch-key">{project.key}</span>
              </span>
            </>
          ) : (
            <span className="project-switch-name muted">No project</span>
          )}
          <ChevronsUpDown size={14} className="project-switch-caret" />
        </button>
      )}
    >
      {(close) => (
        <>
          {projects.length > 6 && (
            <div className="popover-search">
              <Search size={13} className="muted" />
              <input autoFocus placeholder="Find a project…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          )}
          <div className="menu-scroll">
            {list.map((p) => (
              <div key={p.id} className="project-row" {...contextMenu(() => projectMenu(p))}>
                <MenuItem
                  icon={
                    <span className="project-swatch sm" style={{ background: p.color }}>
                      {p.name.charAt(0).toUpperCase()}
                    </span>
                  }
                  right={p.id === project?.id ? <Check size={14} /> : <span className="project-key">{p.key}</span>}
                  onClick={() => {
                    switchTo(p.id);
                    close();
                  }}
                >
                  <span className="project-row-name">
                    <span className="project-row-label">{p.name}</span>
                    <ProjectBadges projectId={p.id} size={11} />
                  </span>
                </MenuItem>
                <button
                  className="icon-btn sm project-row-settings"
                  title={`${p.name} settings`}
                  aria-label={`${p.name} settings`}
                  onClick={() => {
                    close();
                    openProjectSettings(p.id);
                  }}
                >
                  <Settings size={14} />
                </button>
              </div>
            ))}
            {!list.length && <div className="menu-empty">{projects.length ? 'No matching project.' : 'No projects yet.'}</div>}
          </div>
          <MenuSeparator />
          <MenuItem icon={<Plus size={14} />} onClick={() => { close(); useUi.setState({ projectDialog: { mode: 'create' } }); }}>
            New project…
          </MenuItem>
          {project && (
            <>
              <MenuItem icon={<Pencil size={14} />} onClick={() => { close(); openProjectSettings(project.id); }}>
                Project settings…
              </MenuItem>
              <MenuItem icon={<Trash2 size={14} />} danger onClick={() => { close(); void deleteProject(project); }}>
                Delete “{project.name}”…
              </MenuItem>
            </>
          )}
        </>
      )}
    </Popover>
  );
}

/** True while the desktop window is in macOS full screen (the window buttons are hidden then). */
export function useFullscreen() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | undefined;
    let alive = true;
    void import('@tauri-apps/api/window').then(async ({ getCurrentWindow }) => {
      const w = getCurrentWindow();
      const check = () => void w.isFullscreen().then((f) => alive && setFull(f)).catch(() => {});
      check();
      const off = await w.onResized(check);
      if (alive) unlisten = off;
      else off();
    });
    return () => {
      alive = false;
      unlisten?.();
    };
  }, []);
  return full;
}

/** Minimize / maximize / close for Windows and Linux, where the app draws its own title bar. */
function WindowControls() {
  const [maximized, setMaximized] = useState(false);
  const win = () => import('@tauri-apps/api/window').then((m) => m.getCurrentWindow());
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let alive = true;
    void win().then(async (w) => {
      const check = () => void w.isMaximized().then((m) => alive && setMaximized(m)).catch(() => {});
      check();
      const off = await w.onResized(check);
      if (alive) unlisten = off;
      else off();
    });
    return () => {
      alive = false;
      unlisten?.();
    };
  }, []);
  return (
    <div className={cx('window-controls', isWindows ? 'win' : 'linux')}>
      <button aria-label="Minimize" onClick={() => void win().then((w) => w.minimize())}>
        <Minus size={isWindows ? 15 : 13} strokeWidth={isWindows ? 1.25 : 2} />
      </button>
      <button aria-label={maximized ? 'Restore' : 'Maximize'} onClick={() => void win().then((w) => w.toggleMaximize())}>
        {maximized ? <Copy size={isWindows ? 12 : 11} strokeWidth={isWindows ? 1.25 : 2} /> : <Square size={isWindows ? 12 : 11} strokeWidth={isWindows ? 1.25 : 2} />}
      </button>
      <button className="close" aria-label="Close" onClick={() => void win().then((w) => w.close())}>
        <X size={isWindows ? 16 : 13} strokeWidth={isWindows ? 1.25 : 2} />
      </button>
    </div>
  );
}

/**
 * Windows / Linux desktop: a slim draggable strip with the window buttons (the native title bar is off).
 * macOS keeps its own buttons, overlaid on the sidebar; the browser needs neither.
 */
export function TitleBar() {
  if (!isTauri || isMac) return null;
  return (
    <header className="titlebar" data-tauri-drag-region>
      <WindowControls />
    </header>
  );
}
