import { useEffect } from 'react';
import { FolderKanban, Plus } from 'lucide-react';
import { useActiveProject, useApp, actions } from './store';
import { clearSelection, setSelection, setView, useUi } from './ui';
import { useApplyTheme } from './theme';
import { cx } from './lib/format';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/ProjectSwitcher';
import { BoardView } from './components/board/BoardView';
import { StoryPanel } from './components/board/StoryPanel';
import { NewStoryDialog } from './components/board/NewStoryDialog';
import { NotesView } from './components/notes/NotesView';
import { ProjectDialog } from './components/ProjectDialog';
import { SettingsView } from './components/SettingsView';
import { ConfirmHost } from './components/ui/Confirm';
import { ToastHost } from './components/ui/Toast';
import { ContextMenuHost } from './components/ui/ContextMenu';
import { EpicsView } from './components/epics/EpicsView';
import { deleteStoriesWithConfirm, duplicateStories } from './components/board/storyActions';
import { isMac, isTauri } from './platform/env';
import { PluginsView, PluginViewHost } from './components/plugins/PluginsView';
import { CommandPalette } from './components/CommandPalette';
import { AboutView } from './components/AboutView';

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

export function App() {
  useApplyTheme();
  const hydrated = useApp((s) => s.hydrated);
  const project = useActiveProject();
  const projectCount = useApp((s) => s.data.projects.length);
  const view = useUi((s) => s.view);
  const storyOpen = useUi((s) => !!s.openStoryId);
  const sidebarHidden = useUi((s) => s.sidebarHidden);

  // If the active project vanished (deleted/imported), pick the first one.
  useEffect(() => {
    if (hydrated && !project && projectCount > 0) actions().setActiveProject(actions().data.projects[0].id);
  }, [hydrated, project, projectCount]);

  // The story panel belongs to the screen it was opened on: close it when navigating away.
  const activeProjectId = useApp((s) => s.data.settings.activeProjectId);
  useEffect(() => {
    useUi.setState((s) => ({ openStoryId: s.pendingStoryId, pendingStoryId: null }));
  }, [view, activeProjectId]);

  // Global shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      // ⌘K opens the command palette from anywhere (the rich text editors keep ⌘K for links).
      if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !(e.target as HTMLElement | null)?.isContentEditable) {
        e.preventDefault();
        useUi.setState((s) => ({ paletteOpen: !s.paletteOpen }));
        return;
      }
      if (mod && e.key === '1') { e.preventDefault(); setView('board'); return; }
      if (mod && e.key === '2') { e.preventDefault(); setView('epics'); return; }
      if (mod && e.key === '3') { e.preventDefault(); setView('notes'); return; }
      if (mod && e.key === ',') { e.preventDefault(); setView('settings'); return; }
      if (mod && e.key === '\\') { e.preventDefault(); useUi.setState((s) => ({ sidebarHidden: !s.sidebarHidden })); return; }
      if (isTyping(e) || e.altKey || document.querySelector('.modal-backdrop, .popover, .ctx-menu')) return;
      if ((e.target as HTMLElement | null)?.closest?.('.plugin-view-root')) return; // plugin views own their keys
      const ui = useUi.getState();
      // Multi-select shortcuts on the board
      if (ui.view === 'board') {
        if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); setSelection(ui.visibleStoryIds); return; }
        if (e.key === 'Escape' && ui.selectedStoryIds.length) { clearSelection(); return; }
        if (mod && e.key.toLowerCase() === 'd' && (ui.selectedStoryIds.length || ui.openStoryId)) {
          e.preventDefault();
          duplicateStories(ui.selectedStoryIds.length ? ui.selectedStoryIds : [ui.openStoryId!]);
          return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && ui.selectedStoryIds.length) {
          e.preventDefault();
          void deleteStoriesWithConfirm(ui.selectedStoryIds);
          return;
        }
      }
      if (mod) return;
      const p = actions().data.projects.find((x) => x.id === actions().data.settings.activeProjectId);
      if (!p) return;
      if (e.key === 'n' || e.key === 'c') {
        e.preventDefault();
        if (ui.view === 'board') useUi.setState({ newStory: {} });
        else if (ui.view === 'plugins' || ui.view === 'settings' || ui.view === 'about' || ui.view.startsWith('plugin:')) return;
        else if (ui.view === 'epics') {
          const ep = actions().createEpic(p.id, { name: 'New epic' });
          useUi.setState({ openEpicId: ep.id });
        } else {
          const n = actions().createNote(p.id);
          useUi.setState({ openNoteId: n.id });
        }
      } else if (e.key === '/' && ui.view === 'board') {
        e.preventDefault();
        document.getElementById('board-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    // Desktop: no browser context menu on chrome (text fields and the editor keep theirs).
    const onCtx = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (isTauri && !t.closest('input, textarea, [contenteditable="true"]')) e.preventDefault();
    };
    window.addEventListener('contextmenu', onCtx);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('contextmenu', onCtx);
    };
  }, []);

  if (!hydrated) return <div className="boot" />;

  return (
    <div
      className={cx('app', sidebarHidden && 'sidebar-hidden', isTauri && !isMac && 'custom-titlebar')}
      // The chrome around the page takes a soft tint of the open project's color.
      style={project ? ({ '--project': project.color } as React.CSSProperties) : undefined}
    >
      <TitleBar />
      <div className="app-body">
        <Sidebar />
        <main className={cx('page', storyOpen && 'with-panel')}>
          {view === 'settings' ? (
            <SettingsView />
          ) : view === 'about' ? (
            <AboutView />
          ) : view === 'plugins' ? (
            <PluginsView />
          ) : view.startsWith('plugin:') ? (
            <PluginViewHost />
          ) : !project ? (
            <div className="empty-state">
              <FolderKanban size={30} strokeWidth={1.5} />
              <h2>Create your first project</h2>
              <p>Each project has its own board, labels, story IDs and notes.</p>
              <button className="btn primary" onClick={() => useUi.setState({ projectDialog: { mode: 'create' } })}>
                <Plus size={15} /> New project
              </button>
            </div>
          ) : view === 'board' ? (
            <>
              <BoardView project={project} />
              <StoryPanel />
            </>
          ) : view === 'epics' ? (
            <>
              <EpicsView project={project} />
              <StoryPanel floating />
            </>
          ) : (
            <NotesView project={project} />
          )}
        </main>
      </div>

      <ProjectDialog />
      <NewStoryDialog />
      <CommandPalette />
      <ConfirmHost />
      <ToastHost />
      <ContextMenuHost />
    </div>
  );
}
