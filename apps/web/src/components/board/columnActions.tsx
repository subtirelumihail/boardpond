import { Archive, ArrowDownUp, ArrowLeft, ArrowRight, CircleDot, FoldHorizontal, Pencil, Plus, Trash2, ListPlus, UnfoldHorizontal } from 'lucide-react';
import { COLUMN_SORTS, isSorted, type Column, type ColumnKind, type ColumnSortBy, type Project } from '@boardpond/core';
import { actions } from '../../store';
import { useUi } from '../../ui';
import { confirmDialog } from '../ui/Confirm';
import { toast } from '../ui/Toast';
import type { MenuSpec } from '../ui/ContextMenu';

export const KIND_LABELS: Record<ColumnKind, string> = {
  backlog: 'Backlog',
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
};

export function startRenameColumn(columnId: string) {
  useUi.setState({ renamingColumnId: columnId });
}

export function addColumnAt(project: Project, index: number) {
  // New columns default to the "To do" status type; change it from the column menu.
  const col = actions().addColumn(project.id, 'New column', 'todo', index);
  startRenameColumn(col.id);
}

export async function archiveColumnWithConfirm(project: Project, columnId: string) {
  const a = actions();
  const col = project.columns.find((c) => c.id === columnId);
  const ids = a.data.stories.filter((s) => s.columnId === columnId && !s.archivedAt).map((s) => s.id);
  if (!col || !ids.length) return;
  const ok = await confirmDialog({
    title: `Archive all stories in “${col.name}”?`,
    message: `${ids.length} ${ids.length === 1 ? 'story' : 'stories'} will move to the archive. You can restore them any time from Archived.`,
    confirmLabel: `Archive ${ids.length}`,
  });
  if (!ok) return;
  a.archiveStories(ids);
  useUi.setState((s) => ({ selectedStoryIds: s.selectedStoryIds.filter((x) => !ids.includes(x)) }));
  toast(`${ids.length} ${ids.length === 1 ? 'story' : 'stories'} archived`, 'info', { label: 'Undo', onClick: () => a.unarchiveStories(ids) });
}

async function deleteColumnWithConfirm(project: Project, columnId: string) {
  const a = actions();
  const col = project.columns.find((c) => c.id === columnId);
  if (!col) return;
  const fallback = project.columns.find((c) => c.id !== columnId);
  const count = a.data.stories.filter((s) => s.columnId === columnId).length;
  const ok = await confirmDialog({
    title: `Delete column “${col.name}”?`,
    message: count ? `Its ${count} ${count === 1 ? 'story moves' : 'stories move'} to “${fallback?.name}”.` : 'The column is empty.',
    confirmLabel: 'Delete column',
    danger: true,
  });
  if (ok) a.deleteColumn(project.id, columnId);
}

/** Short label for a column's sort, e.g. "Priority" or "Priority ↑" when reversed. */
export function sortLabel(column: Column) {
  if (!isSorted(column.sort)) return 'Manual';
  const label = COLUMN_SORTS.find((x) => x.value === column.sort!.by)?.label ?? column.sort.by;
  return column.sort.reverse ? `${label} (reversed)` : label;
}

/** The "Sort by" choices for a column (also used by the sort chip in the column header). */
export function sortMenu(project: Project, column: Column): MenuSpec[] {
  const a = actions();
  const set = (by: ColumnSortBy, reverse = false) => a.updateColumn(project.id, column.id, { sort: by === 'manual' ? null : { by, reverse } });
  const current = column.sort?.by ?? 'manual';
  return [
    ...COLUMN_SORTS.map<MenuSpec>((o) => ({
      label: o.label,
      hint: o.hint,
      checked: current === o.value,
      onSelect: () => set(o.value, o.value === current ? !!column.sort?.reverse : false),
    })),
    { type: 'separator' },
    {
      label: 'Reverse order',
      checked: !!column.sort?.reverse,
      disabled: !isSorted(column.sort),
      onSelect: () => set(current, !column.sort?.reverse),
    },
  ];
}

export function columnMenu(project: Project, columnId: string): MenuSpec[] {
  const a = actions();
  const idx = project.columns.findIndex((c) => c.id === columnId);
  const col = project.columns[idx];
  if (!col) return [];
  const count = a.data.stories.filter((s) => s.columnId === columnId && !s.archivedAt).length;
  return [
    { label: 'Add story', icon: <Plus size={14} />, onSelect: () => useUi.setState({ newStory: { columnId } }) },
    { type: 'separator' },
    { label: 'Rename', icon: <Pencil size={14} />, onSelect: () => startRenameColumn(columnId) },
    col.collapsed
      ? { label: 'Expand column', icon: <UnfoldHorizontal size={14} />, onSelect: () => a.updateColumn(project.id, columnId, { collapsed: false }) }
      : { label: 'Collapse column', icon: <FoldHorizontal size={14} />, onSelect: () => a.updateColumn(project.id, columnId, { collapsed: true }) },
    {
      label: 'Status type',
      icon: <CircleDot size={14} />,
      hint: KIND_LABELS[col.kind],
      submenu: (Object.keys(KIND_LABELS) as ColumnKind[]).map((k) => ({
        label: KIND_LABELS[k],
        icon: <span className={`col-dot kind-${k}`} />,
        checked: col.kind === k,
        onSelect: () => a.updateColumn(project.id, columnId, { kind: k }),
      })),
    },
    { label: 'Sort by', icon: <ArrowDownUp size={14} />, hint: sortLabel(col), submenu: sortMenu(project, col) },
    { label: 'Move left', icon: <ArrowLeft size={14} />, disabled: idx === 0, onSelect: () => a.moveColumn(project.id, columnId, -1) },
    { label: 'Move right', icon: <ArrowRight size={14} />, disabled: idx === project.columns.length - 1, onSelect: () => a.moveColumn(project.id, columnId, 1) },
    { type: 'separator' },
    { label: 'Add column before', icon: <ListPlus size={14} />, onSelect: () => addColumnAt(project, idx) },
    { label: 'Add column after', icon: <ListPlus size={14} />, onSelect: () => addColumnAt(project, idx + 1) },
    { type: 'separator' },
    {
      label: count ? `Archive all stories (${count})` : 'Archive all stories',
      icon: <Archive size={14} />,
      disabled: !count,
      onSelect: () => void archiveColumnWithConfirm(project, columnId),
    },
    {
      label: 'Delete column',
      icon: <Trash2 size={14} />,
      danger: true,
      disabled: project.columns.length <= 1,
      onSelect: () => void deleteColumnWithConfirm(project, columnId),
    },
  ];
}
