import { FileText, Info, Layers, LayoutGrid, Puzzle, Settings } from 'lucide-react';
import { actions, useApp } from '../store';
import { setView, useUi } from '../ui';
import { cx } from '../lib/format';
import { ProjectSwitcher, useFullscreen } from './ProjectSwitcher';
import { SyncButtons } from './SyncButtons';
import { PaletteButton } from './CommandPalette';
import { isMac, isTauri } from '../platform/env';

export function Sidebar() {
  const view = useUi((s) => s.view);
  const activeId = useApp((s) => s.data.settings.activeProjectId);
  const noteCount = useApp((s) => s.data.notes.filter((n) => n.projectId === activeId).length);
  const epicCount = useApp((s) => s.data.epics.filter((e) => e.projectId === activeId).length);
  const storyCount = useApp((s) => s.data.stories.filter((x) => x.projectId === activeId && !x.archivedAt).length);
  const fullscreen = useFullscreen();

  return (
    <aside className="sidebar">
      {/* macOS: room for the window buttons (hidden in full screen), and a handle to drag the window. */}
      <div className={cx('sidebar-top', isTauri && isMac && !fullscreen && 'traffic-space')} data-tauri-drag-region>
        <ProjectSwitcher />
      </div>
      <PaletteButton />
      <nav className="nav">
        <div className={cx('nav-item', view === 'board' && 'active')}>
          <button
            className="nav-main"
            onClick={() => {
              setView('board');
              // Always the Board tab, even if Backlog / List / Archived was open last.
              if (actions().data.settings.boardView !== 'board') actions().updateSettings({ boardView: 'board' });
            }}
            disabled={!activeId}
          >
            <LayoutGrid size={16} />
            <span>Board</span>
            {activeId && storyCount > 0 && <span className="nav-count">{storyCount}</span>}
          </button>
        </div>

        <div className={cx('nav-item', view === 'epics' && 'active')}>
          <button className="nav-main" onClick={() => setView('epics')} disabled={!activeId}>
            <Layers size={16} />
            <span>Epics</span>
            {activeId && epicCount > 0 && <span className="nav-count">{epicCount}</span>}
          </button>
        </div>

        <div className={cx('nav-item', view === 'notes' && 'active')}>
          <button className="nav-main" onClick={() => setView('notes')} disabled={!activeId}>
            <FileText size={16} />
            <span>Notes</span>
            {activeId && noteCount > 0 && <span className="nav-count">{noteCount}</span>}
          </button>
        </div>
      </nav>

      <div className="sidebar-bottom">
        <SyncButtons />
        <button className={cx('nav-main subtle', (view === 'plugins' || view.startsWith('plugin:')) && 'active')} onClick={() => setView('plugins')}>
          <Puzzle size={16} />
          <span>Plugins</span>
        </button>
        <button className={cx('nav-main subtle', view === 'settings' && 'active')} onClick={() => setView('settings')}>
          <Settings size={16} />
          <span>Settings</span>
        </button>
        <button className={cx('nav-main subtle', view === 'about' && 'active')} onClick={() => setView('about')}>
          <Info size={16} />
          <span>About</span>
        </button>
      </div>
    </aside>
  );
}
