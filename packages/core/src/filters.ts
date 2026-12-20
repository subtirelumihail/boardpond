import { storyKey } from './ids';
import { NO_EPIC, type ColumnSort, type ColumnSortBy, type Epic, type Project, type Story, type StoryFilters } from './types';
import { PRIORITIES } from './defaults';

export const EMPTY_FILTERS: StoryFilters = { search: '', labelIds: [], priorities: [], types: [], epicIds: [] };

export function hasActiveFilters(f: StoryFilters): boolean {
  return !!f.search.trim() || f.labelIds.length > 0 || f.priorities.length > 0 || f.types.length > 0 || f.epicIds.length > 0;
}

export function filterStories(stories: Story[], project: Project | undefined, f: StoryFilters): Story[] {
  const q = f.search.trim().toLowerCase();
  return stories.filter((s) => {
    if (f.labelIds.length && !f.labelIds.some((id) => s.labelIds.includes(id))) return false;
    if (f.priorities.length && !f.priorities.includes(s.priority)) return false;
    if (f.types.length && !f.types.includes(s.type)) return false;
    if (f.epicIds.length && !f.epicIds.includes(s.epicId ?? NO_EPIC)) return false;
    if (q) {
      const hay = `${storyKey(project, s)} ${s.title} ${s.description.text}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function sortByOrder<T extends { order: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.order - b.order);
}

export const COLUMN_SORTS: { value: ColumnSortBy; label: string; hint: string }[] = [
  { value: 'manual', label: 'Manual', hint: 'The order you drag stories into' },
  { value: 'priority', label: 'Priority', hint: 'Urgent first' },
  { value: 'due', label: 'Due date', hint: 'Soonest first' },
  { value: 'created', label: 'Date created', hint: 'Newest first' },
  { value: 'updated', label: 'Last updated', hint: 'Most recent first' },
  { value: 'title', label: 'Title', hint: 'A → Z' },
  { value: 'number', label: 'ID', hint: 'Lowest first' },
  { value: 'type', label: 'Type', hint: 'Bugs first' },
];

export const isSorted = (sort: ColumnSort | null | undefined): sort is ColumnSort => !!sort && sort.by !== 'manual';

const RANK = Object.fromEntries(PRIORITIES.map((p) => [p.value, p.rank]));
const TYPE_RANK: Record<string, number> = { bug: 0, feature: 1, improvement: 2, task: 3 };
/** Natural, case-insensitive title order. The command line's embedded engine (QuickJS) has no Intl: compare by hand there. */
const titleCmp: { compare(a: string, b: string): number } =
  typeof Intl !== 'undefined' && Intl.Collator
    ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
    : {
        compare(a, b) {
          const split = (s: string) => s.toLowerCase().match(/\d+|\D+/g) ?? [];
          const x = split(a), y = split(b);
          for (let i = 0; i < Math.min(x.length, y.length); i++) {
            const n = /^\d/.test(x[i]) && /^\d/.test(y[i]) ? Number(x[i]) - Number(y[i]) : x[i] < y[i] ? -1 : x[i] > y[i] ? 1 : 0;
            if (n) return n;
          }
          return x.length - y.length;
        },
      };

/**
 * Stories of one column in the column's order: by its sort setting, or by hand (`order`) when it has none.
 * Ties keep the manual order. Stories without a due date always go last.
 */
export function sortColumnStories<T extends Story>(stories: T[], sort: ColumnSort | null | undefined): T[] {
  if (!isSorted(sort)) return sortByOrder(stories);
  const dir = sort.reverse ? -1 : 1;
  const cmp = (a: T, b: T): number => {
    switch (sort.by) {
      case 'priority':
        return dir * ((RANK[b.priority] ?? 0) - (RANK[a.priority] ?? 0));
      case 'due':
        if (!a.dueDate || !b.dueDate) return (a.dueDate ? 0 : 1) - (b.dueDate ? 0 : 1);
        return dir * a.dueDate.localeCompare(b.dueDate);
      case 'created':
        return dir * (b.createdAt - a.createdAt);
      case 'updated':
        return dir * (b.updatedAt - a.updatedAt);
      case 'title':
        return dir * titleCmp.compare(a.title, b.title);
      case 'number':
        return dir * (a.number - b.number);
      case 'type':
        return dir * ((TYPE_RANK[a.type] ?? 9) - (TYPE_RANK[b.type] ?? 9));
      default:
        return 0;
    }
  };
  return [...stories].sort((a, b) => cmp(a, b) || a.order - b.order);
}

/** Order value for an item placed between two neighbours (either may be missing). */
export function orderBetween(before?: number, after?: number): number {
  if (before === undefined && after === undefined) return 1000;
  if (before === undefined) return (after as number) - 1000;
  if (after === undefined) return before + 1000;
  return (before + after) / 2;
}

export interface EpicProgress {
  total: number;
  done: number;
  inProgress: number;
  percent: number;
}

/** Progress of an epic = share of its stories sitting in a "done" column. */
export function epicProgress(epic: Pick<Epic, 'id'>, stories: Story[], project: Project | undefined): EpicProgress {
  const kind = new Map(project?.columns.map((c) => [c.id, c.kind]) ?? []);
  let total = 0;
  let done = 0;
  let inProgress = 0;
  for (const s of stories) {
    if (s.epicId !== epic.id) continue;
    total++;
    const k = kind.get(s.columnId);
    if (k === 'done') done++;
    else if (k === 'doing') inProgress++;
  }
  return { total, done, inProgress, percent: total ? Math.round((done / total) * 100) : 0 };
}

/** Sub tasks of a story, in board order (column, then position). */
export function subtasksOf(stories: Story[], parentId: string, project?: Project): Story[] {
  const colIdx = new Map(project?.columns.map((c, i) => [c.id, i]) ?? []);
  return sortByOrder(stories.filter((s) => s.parentId === parentId)).sort(
    (a, b) => (colIdx.get(a.columnId) ?? 0) - (colIdx.get(b.columnId) ?? 0),
  );
}

/** Progress of a story's sub tasks (archived ones count, like epics). */
export function subtaskProgress(stories: Story[], parentId: string, project: Project | undefined): EpicProgress {
  const kind = new Map(project?.columns.map((c) => [c.id, c.kind]) ?? []);
  let total = 0;
  let done = 0;
  let inProgress = 0;
  for (const s of stories) {
    if (s.parentId !== parentId) continue;
    total++;
    const k = kind.get(s.columnId);
    if (k === 'done') done++;
    else if (k === 'doing') inProgress++;
  }
  return { total, done, inProgress, percent: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * Board/list order with sub tasks pulled up under their parent: a sub task whose parent is in the
 * same list comes right after it (in its own order); the rest keep their place.
 */
export function groupWithParents<T extends Pick<Story, 'id' | 'parentId'>>(ordered: T[]): T[] {
  const ids = new Set(ordered.map((s) => s.id));
  const children = new Map<string, T[]>();
  for (const s of ordered) if (s.parentId && ids.has(s.parentId)) (children.get(s.parentId) ?? children.set(s.parentId, []).get(s.parentId)!).push(s);
  const out: T[] = [];
  for (const s of ordered) {
    if (s.parentId && ids.has(s.parentId)) continue;
    out.push(s);
    for (const c of children.get(s.id) ?? []) out.push(c);
  }
  return out;
}
