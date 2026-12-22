import { create } from 'zustand';
import { EMPTY_FILTERS, type StoryFilters } from '@boardpond/core';
import { actions } from './store';

/** 'plugins' is the plugin manager; `plugin:<pluginId>/<viewId>` is a view a plugin registered. */
export type View = 'board' | 'epics' | 'notes' | 'plugins' | 'settings' | 'about' | `plugin:${string}`;
export type ProjectDialogTab = 'general' | 'labels' | 'columns';

interface UiState {
  view: View;
  openStoryId: string | null;
  /** Story to open once a project/view switch has settled (the switch itself closes the panel). */
  pendingStoryId: string | null;
  openNoteId: string | null;
  openEpicId: string | null;
  filters: Record<string, StoryFilters>;
  projectDialog: { mode: 'create' } | { mode: 'edit'; projectId: string; tab?: ProjectDialogTab } | null;
  newStory: { columnId?: string; epicId?: string } | null;
  sidebarHidden: boolean;
  /** Multi-select on the board / list. */
  selectedStoryIds: string[];
  selectionAnchor: string | null;
  /** Story ids currently visible on the board, in visual order (for shift-select / select all). */
  visibleStoryIds: string[];
  /** Stories created since the filters last changed: always shown, even if they don't match. */
  revealedStoryIds: string[];
  /** Board column whose name is being edited inline. */
  renamingColumnId: string | null;
  /** Command palette (⌘K). */
  paletteOpen: boolean;
}

const VIEW_KEY = 'boardpond:view';
const savedView = (localStorage.getItem(VIEW_KEY) ?? localStorage.getItem('projectboard:view')) as View | null;

export const useUi = create<UiState>(() => ({
  view: savedView === 'notes' || savedView === 'epics' || savedView === 'plugins' || savedView === 'settings' || savedView === 'about' || savedView?.startsWith('plugin:') ? savedView : 'board',
  openStoryId: null,
  pendingStoryId: null,
  openNoteId: null,
  openEpicId: null,
  filters: {},
  projectDialog: null,
  newStory: null,
  sidebarHidden: false,
  selectedStoryIds: [],
  selectionAnchor: null,
  visibleStoryIds: [],
  revealedStoryIds: [],
  renamingColumnId: null,
  paletteOpen: false,
}));

useUi.subscribe((s) => localStorage.setItem(VIEW_KEY, s.view));

export const setView = (view: View) => useUi.setState({ view, selectedStoryIds: [], selectionAnchor: null });

export function openProjectSettings(projectId: string, tab: ProjectDialogTab = 'general') {
  useUi.setState({ projectDialog: { mode: 'edit', projectId, tab } });
}

export function useFilters(projectId: string | undefined): StoryFilters {
  return useUi((s) => (projectId && s.filters[projectId]) || EMPTY_FILTERS);
}

export function setFilters(projectId: string, patch: Partial<StoryFilters>) {
  useUi.setState((s) => ({
    filters: { ...s.filters, [projectId]: { ...EMPTY_FILTERS, ...(s.filters[projectId] ?? {}), ...patch } },
    revealedStoryIds: [],
  }));
}

export function clearFilters(projectId: string) {
  useUi.setState((s) => ({ filters: { ...s.filters, [projectId]: EMPTY_FILTERS }, revealedStoryIds: [] }));
}

/* ------------------------------ selection ------------------------------ */

export function clearSelection() {
  useUi.setState({ selectedStoryIds: [], selectionAnchor: null });
}

export function setSelection(ids: string[]) {
  useUi.setState({ selectedStoryIds: ids, selectionAnchor: ids[ids.length - 1] ?? null });
}

export function toggleSelected(id: string) {
  useUi.setState((s) => {
    const has = s.selectedStoryIds.includes(id);
    return {
      selectedStoryIds: has ? s.selectedStoryIds.filter((x) => x !== id) : [...s.selectedStoryIds, id],
      selectionAnchor: id,
    };
  });
}

/**
 * Click on a story card / row.
 *  - plain click: open the story (and drop any selection)
 *  - ⌘/Ctrl click: toggle the story in the selection
 *  - Shift click: select the range from the last anchor, in on-screen order
 */
export function handleStoryClick(e: React.MouseEvent | MouseEvent, id: string) {
  const s = useUi.getState();
  if (e.metaKey || e.ctrlKey) {
    // Start a selection from the currently open story so ⌘-click feels natural.
    if (!s.selectedStoryIds.length && s.openStoryId && s.openStoryId !== id && s.visibleStoryIds.includes(s.openStoryId)) {
      useUi.setState({ selectedStoryIds: [s.openStoryId], openStoryId: null });
    }
    toggleSelected(id);
    useUi.setState({ openStoryId: null });
    return;
  }
  if (e.shiftKey) {
    const order = s.visibleStoryIds;
    const anchor = s.selectionAnchor ?? s.openStoryId ?? id;
    const a = order.indexOf(anchor);
    const b = order.indexOf(id);
    if (a >= 0 && b >= 0) {
      const range = order.slice(Math.min(a, b), Math.max(a, b) + 1);
      const merged = Array.from(new Set([...s.selectedStoryIds, ...range]));
      useUi.setState({ selectedStoryIds: merged, openStoryId: null, selectionAnchor: anchor });
      return;
    }
  }
  useUi.setState({ openStoryId: id, selectedStoryIds: [], selectionAnchor: id });
}

/** Switch to a story's project, show the board and open the story there. */
export function openStoryInProject(projectId: string, storyId: string) {
  useUi.setState({ pendingStoryId: storyId, openNoteId: null, openEpicId: null, selectedStoryIds: [] });
  actions().setActiveProject(projectId);
  setView('board');
}

if (import.meta.env.DEV) (window as unknown as { __pbUi: typeof useUi }).__pbUi = useUi;
