import { Archive, ArchiveRestore, ArrowRightLeft, Copy, CopyPlus, FolderInput, Flag, Layers, PanelRightOpen, Pencil, Plus, Shapes, SquareCheck, Tag, Trash2 } from 'lucide-react';
import { filterStories, hasActiveFilters, NO_EPIC, PRIORITIES, sortByOrder, STORY_TYPES, storyKey, type NewStoryInput } from '@boardpond/core';
import { actions } from '../../store';
import { clearSelection, openProjectSettings, openStoryInProject, setView, toggleSelected, useUi } from '../../ui';
import { confirmDialog } from '../ui/Confirm';
import { toast } from '../ui/Toast';
import type { MenuSpec } from '../ui/ContextMenu';
import { PriorityIcon, TypeIcon } from '../ui/icons';
import { usePlugins } from '../../plugins/host';
import { modKey } from '../../platform/env';

/**
 * Create a story from the board and make sure it shows up:
 *  - quick-add inherits a single filtered epic / the filtered labels,
 *  - if it still doesn't match the filters, it is kept visible anyway and a toast says so.
 */
export function createStoryOnBoard(projectId: string, input: NewStoryInput, opts: { inheritFilters?: boolean } = {}) {
  const a = actions();
  const project = a.data.projects.find((p) => p.id === projectId);
  const f = useUi.getState().filters[projectId];
  const next = { ...input };
  if (opts.inheritFilters && f) {
    const epics = f.epicIds.filter((x) => x !== NO_EPIC);
    if (next.epicId === undefined && epics.length === 1) next.epicId = epics[0];
    if (!next.labelIds?.length && f.labelIds.length) next.labelIds = [...f.labelIds];
  }
  const story = a.createStory(projectId, next);
  if (f && hasActiveFilters(f) && !filterStories([story], project, f).length) {
    useUi.setState((s) => ({ revealedStoryIds: [...s.revealedStoryIds, story.id] }));
    toast(`${storyKey(project, story)} created. It doesn't match the current filters, so it's shown until they change.`);
  }
  return story;
}

export function archiveStories(ids: string[]) {
  if (!ids.length) return;
  actions().archiveStories(ids);
  const ui = useUi.getState();
  useUi.setState({
    selectedStoryIds: ui.selectedStoryIds.filter((x) => !ids.includes(x)),
    openStoryId: ui.openStoryId && ids.includes(ui.openStoryId) && ui.view === 'board' ? null : ui.openStoryId,
  });
  toast(ids.length === 1 ? 'Story archived' : `${ids.length} stories archived`, 'info', {
    label: 'Undo',
    onClick: () => actions().unarchiveStories(ids),
  });
}

export function restoreStories(ids: string[]) {
  if (!ids.length) return;
  actions().unarchiveStories(ids);
  toast(ids.length === 1 ? 'Story restored to the board' : `${ids.length} stories restored to the board`, 'info', {
    label: 'Undo',
    onClick: () => actions().archiveStories(ids),
  });
}

/** Which stories a right-click acts on: the whole selection if the story is part of it. */
export function targetsFor(storyId: string): string[] {
  const sel = useUi.getState().selectedStoryIds;
  return sel.includes(storyId) && sel.length > 1 ? sel : [storyId];
}

export async function deleteStoriesWithConfirm(ids: string[]) {
  const a = actions();
  const stories = a.data.stories.filter((s) => ids.includes(s.id));
  if (!stories.length) return;
  const project = a.data.projects.find((p) => p.id === stories[0].projectId);
  const ok = await confirmDialog({
    title: stories.length === 1 ? `Delete ${storyKey(project, stories[0])}?` : `Delete ${stories.length} stories?`,
    message:
      stories.length === 1
        ? `“${stories[0].title}” will be permanently deleted.`
        : 'The selected stories will be permanently deleted. This cannot be undone.',
    confirmLabel: stories.length === 1 ? 'Delete story' : `Delete ${stories.length} stories`,
    danger: true,
  });
  if (!ok) return;
  a.deleteStories(ids);
  const ui = useUi.getState();
  useUi.setState({
    selectedStoryIds: ui.selectedStoryIds.filter((x) => !ids.includes(x)),
    openStoryId: ui.openStoryId && ids.includes(ui.openStoryId) ? null : ui.openStoryId,
  });
  toast(stories.length === 1 ? 'Story deleted' : `${stories.length} stories deleted`);
}

/**
 * Duplicate stories (with their sub tasks), here or into another project, and say what happened.
 * Same project: Undo removes the copies. Another project: Open jumps to the first copy there.
 */
export function duplicateStories(ids: string[], projectId?: string) {
  const a = actions();
  const before = new Set(a.data.stories.map((s) => s.id));
  let copies;
  try {
    copies = a.duplicateStories(ids, { projectId });
  } catch (err) {
    toast(`Couldn't duplicate: ${(err as Error).message}`, 'error');
    return [];
  }
  if (!copies.length) return [];
  const d = actions().data;
  const created = d.stories.filter((s) => !before.has(s.id)).map((s) => s.id);
  const target = d.projects.find((p) => p.id === copies[0].projectId);
  const sameProject = !projectId || a.data.stories.find((s) => s.id === ids[0])?.projectId === projectId;
  const extra = created.length - copies.length;
  const subs = extra ? ` and ${extra} sub task${extra === 1 ? '' : 's'}` : '';
  const what = copies.length === 1 ? storyKey(target, copies[0]) : `${copies.length} stories`;
  if (sameProject) {
    const ui = useUi.getState();
    // Keep working on the copy if the original was open in the panel.
    if (copies.length === 1 && ui.openStoryId === ids[0]) useUi.setState({ openStoryId: copies[0].id });
    if (ui.selectedStoryIds.length > 1) useUi.setState({ selectedStoryIds: copies.map((c) => c.id) });
    toast(copies.length === 1 ? `Duplicated as ${what}${subs}` : `Duplicated ${what}${subs}`, 'info', {
      label: 'Undo',
      onClick: () => {
        actions().deleteStories(created);
        const u = useUi.getState();
        useUi.setState({
          openStoryId: u.openStoryId && created.includes(u.openStoryId) ? ids[0] : u.openStoryId,
          selectedStoryIds: u.selectedStoryIds.filter((x) => !created.includes(x)),
        });
      },
    });
  } else {
    toast(`Copied ${copies.length === 1 ? `as ${what}` : what}${subs} to ${target?.name}`, 'info', {
      label: 'Open',
      onClick: () => openStoryInProject(copies[0].projectId, copies[0].id),
    });
  }
  return copies;
}

/** "Duplicate to" submenu: every other project. */
export function duplicateToMenu(ids: string[]): MenuSpec[] {
  const a = actions();
  const from = a.data.stories.find((s) => s.id === ids[0])?.projectId;
  const others = a.data.projects.filter((p) => p.id !== from);
  if (!others.length) return [{ type: 'header', label: 'No other projects yet' }];
  return others.map((p) => ({
    label: p.name,
    icon: <span className="project-swatch sm" style={{ background: p.color }}>{p.key.slice(0, 1)}</span>,
    hint: p.key,
    onSelect: () => void duplicateStories(ids, p.id),
  }));
}

export function moveMenu(ids: string[]): MenuSpec[] {
  const a = actions();
  const stories = a.data.stories.filter((s) => ids.includes(s.id));
  const project = a.data.projects.find((p) => p.id === stories[0]?.projectId);
  if (!project) return [];
  return project.columns.map((c) => ({
    label: c.name,
    icon: <span className={`col-dot kind-${c.kind}`} />,
    checked: stories.every((s) => s.columnId === c.id),
    onSelect: () => a.moveStories(ids, c.id),
  }));
}

export function priorityMenu(ids: string[]): MenuSpec[] {
  const a = actions();
  const stories = a.data.stories.filter((s) => ids.includes(s.id));
  return PRIORITIES.map((p) => ({
    label: p.label,
    icon: <PriorityIcon priority={p.value} />,
    checked: stories.every((s) => s.priority === p.value),
    onSelect: () => a.updateStories(ids, { priority: p.value }),
  }));
}

export function typeMenu(ids: string[]): MenuSpec[] {
  const a = actions();
  const stories = a.data.stories.filter((s) => ids.includes(s.id));
  return STORY_TYPES.map((t) => ({
    label: t.label,
    icon: <TypeIcon type={t.value} />,
    checked: stories.every((s) => s.type === t.value),
    onSelect: () => a.updateStories(ids, { type: t.value }),
  }));
}

export function labelsMenu(ids: string[]): MenuSpec[] {
  const a = actions();
  const stories = a.data.stories.filter((s) => ids.includes(s.id));
  const project = a.data.projects.find((p) => p.id === stories[0]?.projectId);
  if (!project) return [];
  return [
    ...project.labels.map<MenuSpec>((l) => ({
      label: l.name,
      icon: <span className="label-dot" style={{ background: l.color }} />,
      checked: stories.every((s) => s.labelIds.includes(l.id)),
      onSelect: () => a.toggleLabelOnStories(ids, l.id),
    })),
    ...(project.labels.length ? [{ type: 'separator' } as MenuSpec] : []),
    { label: 'Edit labels…', icon: <Pencil size={14} />, onSelect: () => openProjectSettings(project.id, 'labels') },
  ];
}

export function epicMenu(ids: string[]): MenuSpec[] {
  const a = actions();
  const stories = a.data.stories.filter((s) => ids.includes(s.id));
  const projectId = stories[0]?.projectId;
  const epics = sortByOrder(a.data.epics.filter((e) => e.projectId === projectId));
  return [
    { label: 'No epic', icon: <span className="epic-swatch empty" />, checked: stories.every((s) => !s.epicId), onSelect: () => a.updateStories(ids, { epicId: null }) },
    ...(epics.length ? [{ type: 'separator' } as MenuSpec] : []),
    ...epics.map<MenuSpec>((e) => ({
      label: e.name,
      icon: <span className="epic-swatch" style={{ background: e.color }} />,
      checked: stories.every((s) => s.epicId === e.id),
      onSelect: () => a.updateStories(ids, { epicId: e.id }),
    })),
    { type: 'separator' },
    {
      label: 'New epic…',
      icon: <Plus size={14} />,
      onSelect: () => {
        if (!projectId) return;
        const epic = a.createEpic(projectId, { name: 'New epic' });
        a.updateStories(ids, { epicId: epic.id });
        useUi.setState({ openEpicId: epic.id, openStoryId: null });
        setView('epics');
      },
    },
  ];
}

/** Full right-click menu for one story (or the selection it belongs to). */
export function storyContextMenu(storyId: string, opts: { selectable?: boolean } = {}): MenuSpec[] {
  const ids = targetsFor(storyId);
  const a = actions();
  const multi = ids.length > 1;
  const story = a.data.stories.find((s) => s.id === storyId);
  const project = a.data.projects.find((p) => p.id === story?.projectId);
  const keys = a.data.stories.filter((s) => ids.includes(s.id)).map((s) => storyKey(project, s));
  const selected = useUi.getState().selectedStoryIds.includes(storyId);
  const pluginItems = usePlugins.getState().storyMenu;
  const installed = usePlugins.getState().installed;

  return [
    ...(multi ? [{ type: 'header', label: `${ids.length} stories selected` } as MenuSpec] : []),
    ...(!multi
      ? [{ label: 'Open', icon: <PanelRightOpen size={14} />, onSelect: () => useUi.setState({ openStoryId: storyId, selectedStoryIds: [] }) } as MenuSpec]
      : []),
    ...(!multi ? [{ type: 'separator' } as MenuSpec] : []),
    { label: 'Move to', icon: <ArrowRightLeft size={14} />, submenu: moveMenu(ids) },
    { label: 'Priority', icon: <Flag size={14} />, submenu: priorityMenu(ids) },
    { label: 'Type', icon: <Shapes size={14} />, submenu: typeMenu(ids) },
    { label: 'Labels', icon: <Tag size={14} />, submenu: labelsMenu(ids) },
    { label: 'Epic', icon: <Layers size={14} />, submenu: epicMenu(ids) },
    ...(pluginItems.length
      ? [
          { type: 'separator' } as MenuSpec,
          ...pluginItems.map<MenuSpec>(({ pluginId, item }) => ({
            label: item.label,
            icon: <span className="plugin-menu-icon">{installed.find((p) => p.manifest.id === pluginId)?.manifest.icon ?? '◧'}</span>,
            onSelect: () =>
              void Promise.resolve()
                .then(() => item.run(ids))
                .catch((err) => toast(`${item.label}: ${(err as Error)?.message ?? err}`, 'error')),
          })),
        ]
      : []),
    { type: 'separator' },
    { label: multi ? `Duplicate ${ids.length} stories` : 'Duplicate', icon: <CopyPlus size={14} />, hint: multi ? undefined : `${modKey} D`, onSelect: () => void duplicateStories(ids) },
    { label: 'Duplicate to', icon: <FolderInput size={14} />, submenu: duplicateToMenu(ids) },
    {
      label: multi ? 'Copy IDs' : 'Copy ID',
      icon: <Copy size={14} />,
      hint: multi ? undefined : keys[0],
      onSelect: () => {
        void navigator.clipboard?.writeText(keys.join(', '));
        toast(multi ? `Copied ${keys.length} IDs` : `Copied ${keys[0]}`);
      },
    },
    ...(opts.selectable
      ? [
          multi
            ? ({ label: 'Clear selection', icon: <SquareCheck size={14} />, onSelect: clearSelection } as MenuSpec)
            : ({ label: selected ? 'Deselect' : 'Select', icon: <SquareCheck size={14} />, hint: '⌘ click', onSelect: () => toggleSelected(storyId) } as MenuSpec),
        ]
      : []),
    { type: 'separator' },
    story?.archivedAt
      ? { label: multi ? 'Restore all' : 'Restore to board', icon: <ArchiveRestore size={14} />, onSelect: () => restoreStories(ids) }
      : { label: multi ? `Archive ${ids.length} stories` : 'Archive', icon: <Archive size={14} />, onSelect: () => archiveStories(ids) },
    {
      label: multi ? `Delete ${ids.length} stories` : 'Delete',
      icon: <Trash2 size={14} />,
      danger: true,
      onSelect: () => void deleteStoriesWithConfirm(ids),
    },
  ];
}
