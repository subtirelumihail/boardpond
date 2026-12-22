import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Archive,
  ArrowRight,
  FileText,
  FolderPlus,
  Inbox,
  Info,
  Layers,
  LayoutGrid,
  List,
  Monitor,
  Moon,
  PanelLeft,
  Plus,
  Puzzle,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { sortByOrder, storyKey, type Settings as AppSettings } from '@boardpond/core';
import { actions, useActiveProject, useApp } from '../store';
import { openProjectSettings, openStoryInProject, setView, useUi } from '../ui';
import { usePlugins, pluginViewKey } from '../plugins/host';
import { createStoryOnBoard } from './board/storyActions';
import { TypeIcon } from './ui/icons';
import { toast } from './ui/Toast';
import { Modal } from './ui/Modal';
import { modKey } from '../platform/env';
import { cx } from '../lib/format';

interface Item {
  id: string;
  group: string;
  icon: ReactNode;
  label: ReactNode;
  /** Text matched against the query (the label is used when this is missing). */
  text: string;
  hint?: ReactNode;
  run: () => void;
}

export const openPalette = () => useUi.setState({ paletteOpen: true });

/** Open a story on the board, also when the board of its project is already showing. */
function openStory(projectId: string, storyId: string) {
  const ui = useUi.getState();
  if (ui.view === 'board' && actions().data.settings.activeProjectId === projectId) useUi.setState({ openStoryId: storyId, selectedStoryIds: [] });
  else openStoryInProject(projectId, storyId);
}

function showBoardTab(tab: AppSettings['boardView']) {
  setView('board');
  if (actions().data.settings.boardView !== tab) actions().updateSettings({ boardView: tab });
}

const matches = (text: string, words: string[]) => {
  const hay = text.toLowerCase();
  return words.every((w) => hay.includes(w));
};

/** Search button for the sidebar. */
export function PaletteButton() {
  return (
    <button className="sidebar-search" onClick={openPalette}>
      <Search size={15} />
      <span>Search…</span>
      <kbd>{modKey}K</kbd>
    </button>
  );
}

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  if (!open) return null;
  return <Palette onClose={() => useUi.setState({ paletteOpen: false })} />;
}

function Palette({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const project = useActiveProject();
  const data = useApp((s) => s.data);
  const pluginViews = usePlugins((s) => s.views);

  const items = useMemo<Item[]>(() => {
    const q = query.trim();
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const out: Item[] = [];
    const projects = sortByOrder(data.projects);
    const byId = new Map(projects.map((p) => [p.id, p]));

    // Search results: only once something is typed.
    if (words.length) {
      const lower = q.toLowerCase().replace(/^#/, '');
      const rank = (pid: string) => (pid === project?.id ? 0 : 1);
      const where = (pid: string) => (pid === project?.id ? undefined : <span className="mono">{byId.get(pid)?.key}</span>);

      // Stories: an exact ID ("WEB-12", or just "12" / "#12" in the open project) comes first,
      // then IDs that start with the query, then title and description matches.
      const storyScore = (s: (typeof data.stories)[number]) => {
        const key = storyKey(byId.get(s.projectId), s).toLowerCase();
        if (key === lower || (s.projectId === project?.id && String(s.number) === lower)) return 0;
        if (key.startsWith(lower)) return 1;
        if (matches(`${key} ${s.title}`, words)) return 2;
        if (matches(s.description.text, words)) return 3;
        return -1;
      };
      const stories = data.stories
        .filter((s) => !s.archivedAt && byId.has(s.projectId))
        .map((s) => ({ s, score: storyScore(s) }))
        .filter((x) => x.score >= 0)
        .sort((a, b) => a.score - b.score || rank(a.s.projectId) - rank(b.s.projectId) || b.s.updatedAt - a.s.updatedAt)
        .slice(0, 8);
      for (const { s } of stories) {
        const key = storyKey(byId.get(s.projectId), s);
        out.push({
          id: `story:${s.id}`,
          group: 'Stories',
          icon: <TypeIcon type={s.type} />,
          label: s.title,
          text: `${key} ${s.title}`,
          hint: <span className="mono">{key}</span>,
          run: () => openStory(s.projectId, s.id),
        });
      }

      // Epics and notes from every project (the open one first), by name or by what's inside.
      const epics = data.epics
        .filter((e) => byId.has(e.projectId) && matches(`${e.name} ${e.description.text}`, words))
        .sort((a, b) => Number(!matches(b.name, words)) - Number(!matches(a.name, words)) || rank(a.projectId) - rank(b.projectId))
        .slice(0, 5);
      for (const e of epics) {
        out.push({
          id: `epic:${e.id}`,
          group: 'Epics',
          icon: <span className="palette-dot" style={{ background: e.color }} />,
          label: e.name,
          text: e.name,
          hint: where(e.projectId),
          run: () => {
            if (e.projectId !== project?.id) actions().setActiveProject(e.projectId);
            setView('epics');
            useUi.setState({ openEpicId: e.id });
          },
        });
      }
      const notes = data.notes
        .filter((n) => byId.has(n.projectId) && matches(`${n.title} ${n.excerpt}`, words))
        .sort((a, b) => Number(!matches(b.title, words)) - Number(!matches(a.title, words)) || rank(a.projectId) - rank(b.projectId) || b.updatedAt - a.updatedAt)
        .slice(0, 5);
      for (const n of notes) {
        out.push({
          id: `note:${n.id}`,
          group: 'Notes',
          icon: <FileText size={15} />,
          label: n.title || 'Untitled',
          text: n.title,
          hint: where(n.projectId),
          run: () => {
            if (n.projectId !== project?.id) actions().setActiveProject(n.projectId);
            setView('notes');
            useUi.setState({ openNoteId: n.id });
          },
        });
      }
    }

    // Quick create: with a query it creates right away, titled with what was typed.
    if (project) {
      const quoted = (what: string) => (q ? <>Create {what} <b>“{q}”</b></> : `New ${what}`);
      const inProject = <>in {project.key}</>;
      out.push(
        {
          id: 'create:story',
          group: 'Create',
          icon: <Plus size={15} />,
          label: quoted('story'),
          text: 'new create story',
          hint: q ? inProject : 'N',
          run: () => {
            if (!q) {
              useUi.setState({ newStory: {} });
              return;
            }
            const story = createStoryOnBoard(project.id, { title: q });
            toast(`${storyKey(project, story)} created`);
            openStory(project.id, story.id);
          },
        },
        {
          id: 'create:epic',
          group: 'Create',
          icon: <Layers size={15} />,
          label: quoted('epic'),
          text: 'new create epic',
          hint: q ? inProject : undefined,
          run: () => {
            const epic = actions().createEpic(project.id, { name: q || 'New epic' });
            setView('epics');
            useUi.setState({ openEpicId: epic.id });
          },
        },
        {
          id: 'create:note',
          group: 'Create',
          icon: <FileText size={15} />,
          label: quoted('note'),
          text: 'new create note',
          hint: q ? inProject : undefined,
          run: () => {
            const note = actions().createNote(project.id, q ? { title: q } : undefined);
            setView('notes');
            useUi.setState({ openNoteId: note.id });
          },
        },
      );
    }

    // Commands and places: filtered by the query.
    const commands: Item[] = [];
    const add = (group: string, id: string, icon: ReactNode, label: string, run: () => void, hint?: ReactNode) =>
      commands.push({ id, group, icon, label, text: label, hint, run });

    if (project) {
      add('Go to', 'go:board', <LayoutGrid size={15} />, 'Board', () => showBoardTab('board'), `${modKey}1`);
      add('Go to', 'go:backlog', <Inbox size={15} />, 'Backlog', () => showBoardTab('backlog'));
      add('Go to', 'go:list', <List size={15} />, 'List', () => showBoardTab('list'));
      add('Go to', 'go:archived', <Archive size={15} />, 'Archived stories', () => showBoardTab('archive'));
      add('Go to', 'go:epics', <Layers size={15} />, 'Epics', () => setView('epics'), `${modKey}2`);
      add('Go to', 'go:notes', <FileText size={15} />, 'Notes', () => setView('notes'), `${modKey}3`);
    }
    for (const { pluginId, view } of pluginViews) {
      add('Go to', `go:plugin:${pluginId}/${view.id}`, view.icon ? <span className="palette-emoji">{view.icon}</span> : <Puzzle size={15} />, view.title, () => setView(pluginViewKey(pluginId, view.id)), 'Plugin');
    }
    add('Go to', 'go:plugins', <Puzzle size={15} />, 'Plugins', () => setView('plugins'));
    add('Go to', 'go:settings', <Settings size={15} />, 'Settings', () => setView('settings'), `${modKey},`);
    add('Go to', 'go:about', <Info size={15} />, 'About Boardpond', () => setView('about'));

    for (const p of projects.filter((p) => p.id !== project?.id)) {
      commands.push({
        id: `project:${p.id}`,
        group: 'Projects',
        icon: <span className="project-swatch sm" style={{ background: p.color }}>{p.name[0]?.toUpperCase()}</span>,
        label: `Switch to ${p.name}`,
        text: `switch project ${p.name} ${p.key}`,
        hint: <span className="mono">{p.key}</span>,
        run: () => actions().setActiveProject(p.id),
      });
    }
    if (project) add('Projects', 'project:settings', <SlidersHorizontal size={15} />, `${project.name} settings`, () => openProjectSettings(project.id));
    add('Projects', 'project:new', <FolderPlus size={15} />, 'New project', () => useUi.setState({ projectDialog: { mode: 'create' } }));

    add('Commands', 'cmd:sidebar', <PanelLeft size={15} />, 'Toggle sidebar', () => useUi.setState((s) => ({ sidebarHidden: !s.sidebarHidden })), `${modKey}\\`);
    add('Commands', 'cmd:theme-light', <Sun size={15} />, 'Theme: Light', () => actions().updateSettings({ theme: 'light' }));
    add('Commands', 'cmd:theme-dark', <Moon size={15} />, 'Theme: Dark', () => actions().updateSettings({ theme: 'dark' }));
    add('Commands', 'cmd:theme-system', <Monitor size={15} />, 'Theme: System', () => actions().updateSettings({ theme: 'system' }));

    if (!words.length) return [...out, ...commands];
    // A command whose name starts with the query ("notes" → Notes) beats content that only mentions it.
    const found = commands.filter((c) => matches(c.text, words));
    const lower = q.toLowerCase();
    const starts = (c: Item) => c.text.toLowerCase().startsWith(lower) || (typeof c.label === 'string' && c.label.toLowerCase().startsWith(lower));
    return [...found.filter(starts), ...out, ...found.filter((c) => !starts(c))];
  }, [query, data, project, pluginViews]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    listRef.current?.querySelector('.palette-item.active')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const run = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault();
      setActive((i) => (i + 1) % Math.max(items.length, 1));
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault();
      setActive((i) => (i - 1 + items.length) % Math.max(items.length, 1));
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      run(items[active]);
    }
  };

  let lastGroup = '';
  return (
    <Modal open onClose={onClose} width={620} className="palette">
      <div className="palette-input-row">
        <Search size={17} className="muted" />
        <input
          autoFocus
          className="palette-input"
          placeholder={project ? 'Search stories (by title or ID), epics and notes, run a command, or type a title to create…' : 'Search or run a command…'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          spellCheck={false}
        />
      </div>
      <div className="palette-list" ref={listRef} role="listbox">
        {items.map((item, i) => {
          const header = item.group !== lastGroup ? item.group : null;
          lastGroup = item.group;
          return (
            <div key={item.id}>
              {header && <div className="palette-group">{header}</div>}
              <button
                className={cx('palette-item', i === active && 'active')}
                role="option"
                aria-selected={i === active}
                onMouseMove={() => i !== active && setActive(i)}
                onClick={() => run(item)}
              >
                <span className="palette-icon">{item.icon}</span>
                <span className="palette-label">{item.label}</span>
                {item.hint && <span className="palette-hint">{item.hint}</span>}
                {i === active && <ArrowRight size={14} className="palette-enter" />}
              </button>
            </div>
          );
        })}
        {!items.length && <div className="list-empty">Nothing matches “{query.trim()}”.</div>}
      </div>
      <div className="palette-footer">
        <span><kbd>↑</kbd> <kbd>↓</kbd> to move</span>
        <span><kbd>↵</kbd> to open</span>
        <span><kbd>esc</kbd> to close</span>
      </div>
    </Modal>
  );
}
