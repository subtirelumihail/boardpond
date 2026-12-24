import { createStore, type StoreApi } from 'zustand/vanilla';
import { DEFAULT_SETTINGS, defaultColumns, defaultLabels, emptyData, PROJECT_COLORS } from './defaults';
import { orderBetween, sortByOrder } from './filters';
import { recordHistory } from './history';
import { sanitizeKey, suggestKey, uid } from './ids';
import type { StorageAdapter } from './storage';
import { EMPTY_RICH_TEXT, USER_ACTOR, type Actor, type Comment, type HistoryEntry, type AppData, type Column, type ColumnKind, type Epic, type Label, type Note, type Project, type RichText, type Settings, type Story } from './types';

export const STORAGE_KEY = 'boardpond:data';

export interface NewProjectInput {
  name: string;
  key?: string;
  color?: string;
  withDefaultLabels?: boolean;
}

export type NewStoryInput = Partial<Omit<Story, 'id' | 'projectId' | 'number' | 'createdAt' | 'updatedAt'>> & {
  title: string;
};

export interface DuplicateOptions {
  /** Copy into this project (default: each story's own project). */
  projectId?: string;
  /** Also copy the sub tasks of copied stories (default true). Archived sub tasks are left out. */
  withSubtasks?: boolean;
}

export type NewEpicInput = Partial<Omit<Epic, 'id' | 'projectId' | 'createdAt' | 'updatedAt'>> & { name: string };

export type StoryPatch = Partial<Omit<Story, 'id' | 'projectId' | 'number' | 'createdAt'>>;

export interface AppState {
  hydrated: boolean;
  data: AppData;
  /** Who is making changes: written into story history and new comments. The app is the user; the CLI says which agent. */
  actor: Actor;
  setActor(actor: Actor): void;

  hydrate(seed?: (api: AppState) => void): Promise<void>;
  flush(): Promise<void>;
  replaceData(data: AppData): void;
  /**
   * Any change to the data, recorded in story history as made by `actor` (default: the current one).
   * For plugins that change stories directly: `change((d) => …, { kind: 'plugin', name: 'GitHub Sync' })`.
   */
  change(fn: (data: AppData) => AppData, actor?: Actor): void;

  // settings
  updateSettings(patch: Partial<Settings>): void;
  setActiveProject(projectId: string | null): void;

  // projects
  isKeyAvailable(key: string, exceptProjectId?: string): boolean;
  createProject(input: NewProjectInput): Project;
  updateProject(id: string, patch: Partial<Pick<Project, 'name' | 'key' | 'color' | 'defaultStoryType'>>): void;
  deleteProject(id: string): void;

  // columns
  /** Adds a column; without an index it goes before the first Done column. */
  addColumn(projectId: string, name: string, kind?: ColumnKind, index?: number): Column;
  moveColumn(projectId: string, columnId: string, delta: number): void;
  /** Archives every (non-archived) story in a column; returns how many. */
  archiveColumn(projectId: string, columnId: string): number;
  updateColumn(projectId: string, columnId: string, patch: Partial<Omit<Column, 'id'>>): void;
  deleteColumn(projectId: string, columnId: string): void;

  // labels
  addLabel(projectId: string, input: Omit<Label, 'id'>): Label;
  updateLabel(projectId: string, labelId: string, patch: Partial<Omit<Label, 'id'>>): void;
  deleteLabel(projectId: string, labelId: string): void;

  // stories
  createStory(projectId: string, input: NewStoryInput): Story;
  updateStory(id: string, patch: StoryPatch): void;
  /** Why `parentId` can't be the parent of story `id` (null when it can). `id` may be omitted for a new story. */
  parentProblem(parentId: string, id?: string): string | null;
  /** Make a story a sub task of another (or a top-level story with null). Returns an error message or null. */
  setStoryParent(id: string, parentId: string | null): string | null;
  moveStory(id: string, columnId: string, index: number): void;
  deleteStory(id: string): void;

  // bulk story actions (multi-select)
  updateStories(ids: string[], patch: StoryPatch): void;
  moveStories(ids: string[], columnId: string): void;
  toggleLabelOnStories(ids: string[], labelId: string): void;
  deleteStories(ids: string[]): void;
  /**
   * Copy stories (all fields, description included), in their project or into another one. Returns the copies of
   * the stories asked for (not their copied sub tasks), in the same order. In the same project a copy lands right
   * after its original and is titled "… (copy)"; in another project it goes to the end of the matching column, and
   * labels and epics are matched by name (missing labels are created).
   */
  duplicateStories(ids: string[], opts?: DuplicateOptions): Story[];
  archiveStories(ids: string[]): void;
  unarchiveStories(ids: string[]): void;

  // comments
  /** Adds a comment to a story, by `author` (default: the current actor). */
  addComment(storyId: string, text: string, author?: Actor): Comment;
  updateComment(id: string, text: string): void;
  deleteComment(id: string): void;

  // epics
  createEpic(projectId: string, input: NewEpicInput): Epic;
  updateEpic(id: string, patch: Partial<Omit<Epic, 'id' | 'projectId' | 'createdAt'>>): void;
  deleteEpic(id: string): void;

  // notes
  createNote(projectId: string, input?: Partial<Pick<Note, 'title' | 'content' | 'excerpt'>>): Note;
  updateNote(id: string, patch: Partial<Pick<Note, 'title' | 'content' | 'excerpt'>>): void;
  setNotePinned(id: string, pinned: boolean): void;
  duplicateNote(id: string): Note | null;
  deleteNote(id: string): void;
}

export type AppStore = StoreApi<AppState>;

/** Fill gaps in data loaded from older versions or hand-edited JSON. */
function toRichText(v: unknown): RichText {
  if (typeof v === 'string') return { blocks: [], text: v };
  if (v && typeof v === 'object' && Array.isArray((v as RichText).blocks)) {
    const r = v as RichText;
    return { blocks: r.blocks, text: typeof r.text === 'string' ? r.text : '' };
  }
  return { ...EMPTY_RICH_TEXT };
}

export function normalizeData(raw: unknown): AppData {
  const base = emptyData();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<AppData>;
  const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
  return {
    // Keep fields this version doesn't know (written by a newer app or the command line), so saving
    // here never wipes them.
    ...(r as object),
    version: 1,
    projects: arr<Project>(r.projects),
    stories: arr<Story>(r.stories).map((s) => ({
      ...s,
      description: toRichText(s.description),
      epicId: s.epicId ?? null,
      parentId: s.parentId ?? null,
      archivedAt: s.archivedAt ?? null,
      labelIds: Array.isArray(s.labelIds) ? s.labelIds : [],
      attachments: Array.isArray(s.attachments) ? s.attachments : [],
    })),
    epics: arr<Epic>(r.epics).map((e) => ({ ...e, description: toRichText(e.description) })),
    notes: arr<Note>(r.notes).map((n) => ({ ...n, pinned: !!n.pinned })),
    comments: arr<Comment>(r.comments).filter((c) => c && c.id && c.storyId).map((c) => ({ ...c, text: String(c.text ?? ''), author: c.author ?? { ...USER_ACTOR } })),
    history: arr<HistoryEntry>(r.history).filter((h) => h && h.id && h.storyId).map((h) => ({ ...h, actor: h.actor ?? { ...USER_ACTOR }, changes: Array.isArray(h.changes) ? h.changes : [] })),
    settings: { ...DEFAULT_SETTINGS, ...(r.settings ?? {}) },
  };
}

export function createAppStore(storage: StorageAdapter, opts: { key?: string; saveDelayMs?: number } = {}): AppStore {
  const key = opts.key ?? STORAGE_KEY;
  const delay = opts.saveDelayMs ?? 300;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let pending: AppData | null = null;

  const writeNow = async () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    const data = pending;
    pending = null;
    if (data) await storage.setItem(key, JSON.stringify(data));
  };

  const store = createStore<AppState>()((set, get) => {
    const now = () => Date.now();
    // Every change to stories goes through here, so it also lands in their history (with who made it).
    const mutate = (fn: (d: AppData) => AppData) => set((s) => ({ data: recordHistory(s.data, fn(s.data), s.actor) }));
    const mapProject = (d: AppData, id: string, fn: (p: Project) => Project): AppData => ({
      ...d,
      projects: d.projects.map((p) => (p.id === id ? { ...fn(p), updatedAt: now() } : p)),
    });

    return {
      hydrated: false,
      data: emptyData(),
      actor: { ...USER_ACTOR },

      setActor(actor) {
        set({ actor });
      },

      async hydrate(seed) {
        let data = emptyData();
        try {
          const raw = await storage.getItem(key);
          if (raw) data = normalizeData(JSON.parse(raw));
        } catch (err) {
          console.error('[boardpond] failed to load data', err);
        }
        set({ data, hydrated: true });
        if (data.projects.length === 0 && seed) {
          seed(get());
          // The sample project's set-up steps aren't history: each story starts with just "created".
          set((st) => ({ data: { ...st.data, history: st.data.history.filter((h) => h.action === 'created') } }));
        }
      },

      flush: writeNow,

      replaceData(data) {
        set({ data: normalizeData(data) });
      },

      change(fn, actor) {
        set((s) => ({ data: recordHistory(s.data, fn(s.data), actor ?? s.actor) }));
      },

      updateSettings(patch) {
        mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
      },

      setActiveProject(projectId) {
        get().updateSettings({ activeProjectId: projectId });
      },

      isKeyAvailable(k, exceptProjectId) {
        const kk = sanitizeKey(k);
        return !!kk && !get().data.projects.some((p) => p.id !== exceptProjectId && p.key === kk);
      },

      createProject(input) {
        const { projects } = get().data;
        const existing = projects.map((p) => p.key);
        let k = sanitizeKey(input.key ?? '');
        if (!k || existing.includes(k)) k = suggestKey(input.key || input.name, existing);
        const t = now();
        const project: Project = {
          id: uid(),
          name: input.name.trim() || 'Untitled project',
          key: k,
          color: input.color ?? PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
          nextNumber: 1,
          columns: defaultColumns(),
          labels: input.withDefaultLabels === false ? [] : defaultLabels(),
          order: projects.length ? Math.max(...projects.map((p) => p.order)) + 1 : 0,
          createdAt: t,
          updatedAt: t,
        };
        mutate((d) => ({
          ...d,
          projects: [...d.projects, project],
          settings: { ...d.settings, activeProjectId: project.id },
        }));
        return project;
      },

      updateProject(id, patch) {
        // Fields passed as undefined mean "unchanged" (they'd otherwise wipe the key or colour).
        const next = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as typeof patch;
        if (next.key !== undefined) {
          const k = sanitizeKey(next.key);
          if (!get().isKeyAvailable(k, id)) delete next.key;
          else next.key = k;
        }
        if (next.name !== undefined && !next.name.trim()) delete next.name;
        mutate((d) => mapProject(d, id, (p) => ({ ...p, ...next })));
      },

      deleteProject(id) {
        mutate((d) => {
          const projects = d.projects.filter((p) => p.id !== id);
          const active = d.settings.activeProjectId === id ? (sortByOrder(projects)[0]?.id ?? null) : d.settings.activeProjectId;
          return {
            ...d,
            projects,
            stories: d.stories.filter((s) => s.projectId !== id),
            epics: d.epics.filter((e) => e.projectId !== id),
            notes: d.notes.filter((n) => n.projectId !== id),
            settings: { ...d.settings, activeProjectId: active },
          };
        });
      },

      addColumn(projectId, name, kind = 'todo', index) {
        const col: Column = { id: uid(), name: name.trim() || 'New column', kind };
        mutate((d) =>
          mapProject(d, projectId, (p) => {
            const columns = [...p.columns];
            let at = index;
            if (at === undefined) {
              // Insert before the first "done" column so Done stays last.
              const doneIdx = p.columns.findIndex((c) => c.kind === 'done');
              at = kind === 'done' || doneIdx < 0 ? columns.length : doneIdx;
            }
            columns.splice(Math.max(0, Math.min(at, columns.length)), 0, col);
            return { ...p, columns };
          }),
        );
        return col;
      },

      moveColumn(projectId, columnId, delta) {
        mutate((d) =>
          mapProject(d, projectId, (p) => {
            const i = p.columns.findIndex((c) => c.id === columnId);
            const j = i + delta;
            if (i < 0 || j < 0 || j >= p.columns.length) return p;
            const columns = [...p.columns];
            const [c] = columns.splice(i, 1);
            columns.splice(j, 0, c);
            return { ...p, columns };
          }),
        );
      },

      archiveColumn(projectId, columnId) {
        const ids = get()
          .data.stories.filter((s) => s.projectId === projectId && s.columnId === columnId && !s.archivedAt)
          .map((s) => s.id);
        get().archiveStories(ids);
        return ids.length;
      },

      updateColumn(projectId, columnId, patch) {
        mutate((d) =>
          mapProject(d, projectId, (p) => ({
            ...p,
            columns: p.columns.map((c) => (c.id === columnId ? { ...c, ...patch } : c)),
          })),
        );
      },

      deleteColumn(projectId, columnId) {
        const project = get().data.projects.find((p) => p.id === projectId);
        if (!project || project.columns.length <= 1) return;
        const fallback = project.columns.find((c) => c.id !== columnId)!;
        mutate((d) => ({
          ...mapProject(d, projectId, (p) => ({ ...p, columns: p.columns.filter((c) => c.id !== columnId) })),
          stories: d.stories.map((s) =>
            s.projectId === projectId && s.columnId === columnId ? { ...s, columnId: fallback.id } : s,
          ),
        }));
      },

      addLabel(projectId, input) {
        const label: Label = { id: uid(), name: input.name.trim() || 'Label', color: input.color };
        mutate((d) => mapProject(d, projectId, (p) => ({ ...p, labels: [...p.labels, label] })));
        return label;
      },

      updateLabel(projectId, labelId, patch) {
        mutate((d) =>
          mapProject(d, projectId, (p) => ({
            ...p,
            labels: p.labels.map((l) => (l.id === labelId ? { ...l, ...patch } : l)),
          })),
        );
      },

      deleteLabel(projectId, labelId) {
        mutate((d) => ({
          ...mapProject(d, projectId, (p) => ({ ...p, labels: p.labels.filter((l) => l.id !== labelId) })),
          stories: d.stories.map((s) =>
            s.projectId === projectId && s.labelIds.includes(labelId)
              ? { ...s, labelIds: s.labelIds.filter((x) => x !== labelId) }
              : s,
          ),
        }));
      },

      createStory(projectId, input) {
        const project = get().data.projects.find((p) => p.id === projectId);
        if (!project) throw new Error('Project not found');
        let parent: Story | undefined;
        if (input.parentId) {
          const problem = get().parentProblem(input.parentId);
          if (problem) throw new Error(problem);
          parent = get().data.stories.find((s) => s.id === input.parentId);
          if (parent?.projectId !== projectId) throw new Error('A sub task must be in the same project as its parent');
        }
        const columnId =
          input.columnId && project.columns.some((c) => c.id === input.columnId)
            ? input.columnId
            : (project.columns.find((c) => c.kind === 'todo') ?? project.columns[0]).id;
        const siblings = get().data.stories.filter((s) => s.projectId === projectId && s.columnId === columnId);
        const t = now();
        const story: Story = {
          description: { ...EMPTY_RICH_TEXT },
          epicId: parent?.epicId ?? null,
          parentId: null,
          archivedAt: null,
          type: project.defaultStoryType ?? 'task',
          priority: 'none',
          labelIds: [],
          attachments: [],
          dueDate: null,
          ...input,
          id: uid(),
          projectId,
          number: project.nextNumber,
          columnId,
          title: input.title.trim() || 'Untitled',
          order: input.order ?? (siblings.length ? Math.max(...siblings.map((s) => s.order)) + 1000 : 1000),
          createdAt: t,
          updatedAt: t,
        };
        mutate((d) => ({
          ...mapProject(d, projectId, (p) => ({ ...p, nextNumber: p.nextNumber + 1 })),
          stories: [...d.stories, story],
        }));
        return story;
      },

      updateStory(id, patch) {
        mutate((d) => ({
          ...d,
          stories: d.stories.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: now() } : s)),
        }));
      },

      parentProblem(parentId, id) {
        const { stories } = get().data;
        const parent = stories.find((s) => s.id === parentId);
        if (!parent) return 'Parent story not found';
        if (parent.id === id) return 'A story cannot be its own parent';
        if (parent.parentId) return 'Sub tasks cannot have sub tasks of their own';
        if (id) {
          const story = stories.find((s) => s.id === id);
          if (!story) return 'Story not found';
          if (story.projectId !== parent.projectId) return 'A sub task must be in the same project as its parent';
          if (stories.some((s) => s.parentId === id)) return 'This story has sub tasks, so it cannot become a sub task';
        }
        return null;
      },

      setStoryParent(id, parentId) {
        if (parentId) {
          const problem = get().parentProblem(parentId, id);
          if (problem) return problem;
        }
        get().updateStory(id, { parentId });
        return null;
      },

      moveStory(id, columnId, index) {
        const { stories } = get().data;
        const story = stories.find((s) => s.id === id);
        if (!story) return;
        const siblings = sortByOrder(
          stories.filter((s) => s.projectId === story.projectId && s.columnId === columnId && s.id !== id),
        );
        const i = Math.max(0, Math.min(index, siblings.length));
        const order = orderBetween(siblings[i - 1]?.order, siblings[i]?.order);
        get().updateStory(id, { columnId, order });
      },

      deleteStory(id) {
        get().deleteStories([id]);
      },

      updateStories(ids, patch) {
        const set_ = new Set(ids);
        mutate((d) => ({
          ...d,
          stories: d.stories.map((s) => (set_.has(s.id) ? { ...s, ...patch, updatedAt: now() } : s)),
        }));
      },

      moveStories(ids, columnId) {
        // Append to the end of the target column, keeping the stories' relative order.
        const { stories } = get().data;
        const set_ = new Set(ids);
        const moving = sortByOrder(stories.filter((s) => set_.has(s.id) && s.columnId !== columnId));
        if (!moving.length) return;
        const rest = stories.filter((s) => s.columnId === columnId && !set_.has(s.id));
        let order = rest.length ? Math.max(...rest.map((s) => s.order)) : 0;
        const orders = new Map(moving.map((s) => [s.id, (order += 1000)]));
        mutate((d) => ({
          ...d,
          stories: d.stories.map((s) => (orders.has(s.id) ? { ...s, columnId, order: orders.get(s.id)!, updatedAt: now() } : s)),
        }));
      },

      toggleLabelOnStories(ids, labelId) {
        const set_ = new Set(ids);
        const targets = get().data.stories.filter((s) => set_.has(s.id));
        // If every target already has the label, remove it; otherwise add it to all.
        const allHave = targets.length > 0 && targets.every((s) => s.labelIds.includes(labelId));
        mutate((d) => ({
          ...d,
          stories: d.stories.map((s) => {
            if (!set_.has(s.id)) return s;
            const labelIds = allHave ? s.labelIds.filter((x) => x !== labelId) : s.labelIds.includes(labelId) ? s.labelIds : [...s.labelIds, labelId];
            return { ...s, labelIds, updatedAt: now() };
          }),
        }));
      },

      duplicateStories(ids, opts = {}) {
        const d0 = get().data;
        const byId = new Map(d0.stories.map((s) => [s.id, s]));
        const asked = [...new Set(ids)].map((id) => byId.get(id)).filter((s): s is Story => !!s);
        if (!asked.length) return [];
        if (opts.projectId && !d0.projects.some((p) => p.id === opts.projectId)) throw new Error('Project not found');
        // What to copy: each story asked for, directly followed by its sub tasks (so their numbers follow on).
        // A sub task asked for together with its parent is copied once, under the parent's copy.
        const askedIds = new Set(asked.map((s) => s.id));
        const sources: Story[] = [];
        const seen = new Set<string>();
        for (const st of asked) {
          if (seen.has(st.id) || (st.parentId && askedIds.has(st.parentId))) continue;
          sources.push(st);
          seen.add(st.id);
          const kids = sortByOrder(d0.stories.filter((k) => k.parentId === st.id && !seen.has(k.id) && (askedIds.has(k.id) || (opts.withSubtasks !== false && !k.archivedAt))));
          for (const k of kids) {
            sources.push(k);
            seen.add(k.id);
          }
        }
        const t = now();
        const idMap = new Map<string, string>();
        let projects = d0.projects.map((p) => ({ ...p, labels: [...p.labels] }));
        const stories = [...d0.stories];
        const created: Story[] = [];
        for (const src of sources) {
          const srcProject = projects.find((p) => p.id === src.projectId)!;
          const target = projects.find((p) => p.id === (opts.projectId ?? src.projectId))!;
          const same = target.id === srcProject.id;
          // Column: the same one, or in another project one with the same name, else the same kind.
          const srcCol = srcProject.columns.find((c) => c.id === src.columnId);
          const column = same
            ? src.columnId
            : (target.columns.find((c) => c.name.toLowerCase() === srcCol?.name.toLowerCase()) ??
                target.columns.find((c) => c.kind === srcCol?.kind) ??
                target.columns.find((c) => c.kind === 'todo') ??
                target.columns[0]
              ).id;
          // Labels and epic, matched by name in another project.
          let labelIds = [...src.labelIds];
          let epicId = src.epicId;
          if (!same) {
            labelIds = [];
            for (const lid of src.labelIds) {
              const l = srcProject.labels.find((x) => x.id === lid);
              if (!l) continue;
              let match = target.labels.find((x) => x.name.toLowerCase() === l.name.toLowerCase());
              if (!match) {
                match = { id: uid(), name: l.name, color: l.color };
                target.labels.push(match);
              }
              labelIds.push(match.id);
            }
            const epic = d0.epics.find((e) => e.id === src.epicId);
            epicId = epic ? (d0.epics.find((e) => e.projectId === target.id && e.name.toLowerCase() === epic.name.toLowerCase())?.id ?? null) : null;
          }
          // Parent: the copy of its parent if that's copied too; else the same parent (same project only).
          const parentId = src.parentId ? (idMap.get(src.parentId) ?? (same ? src.parentId : null)) : null;
          // Position: right after the original in the same column, else at the end of the column.
          const col = sortByOrder(stories.filter((s) => s.projectId === target.id && s.columnId === column));
          let order: number;
          if (same) {
            const after = idMap.get(src.parentId ?? '') ? undefined : col.findIndex((s) => s.id === src.id);
            order = after !== undefined && after >= 0 ? orderBetween(col[after].order, col[after + 1]?.order) : orderBetween(col[col.length - 1]?.order, undefined);
          } else order = orderBetween(col[col.length - 1]?.order, undefined);
          const copy: Story = {
            ...src,
            id: uid(),
            projectId: target.id,
            number: target.nextNumber,
            title: same && !idMap.has(src.parentId ?? '') ? `${src.title} (copy)` : src.title,
            description: JSON.parse(JSON.stringify(src.description)) as RichText,
            columnId: column,
            labelIds,
            epicId,
            parentId,
            order,
            archivedAt: null,
            createdAt: t,
            updatedAt: t,
          };
          target.nextNumber += 1;
          idMap.set(src.id, copy.id);
          stories.push(copy);
          if (asked.includes(src)) created.push(copy);
        }
        // Projects that received copies (new numbers, maybe new labels).
        projects = projects.map((p, i) => (p.nextNumber !== d0.projects[i].nextNumber ? { ...p, updatedAt: t } : d0.projects[i]));
        mutate((d) => ({ ...d, projects, stories }));
        // Keep the requested order in the result.
        return asked.map((a) => created.find((c) => c.id === idMap.get(a.id))!);
      },

      deleteStories(ids) {
        // Sub tasks of a deleted story are kept and become top-level stories.
        const set_ = new Set(ids);
        mutate((d) => ({
          ...d,
          stories: d.stories
            .filter((s) => !set_.has(s.id))
            .map((s) => (s.parentId && set_.has(s.parentId) ? { ...s, parentId: null } : s)),
        }));
      },

      archiveStories(ids) {
        if (!ids.length) return;
        const set_ = new Set(ids);
        const t = now();
        mutate((d) => ({
          ...d,
          stories: d.stories.map((s) => (set_.has(s.id) && !s.archivedAt ? { ...s, archivedAt: t, updatedAt: t } : s)),
        }));
      },

      unarchiveStories(ids) {
        // Restored stories go back to their column, at the bottom.
        const set_ = new Set(ids);
        const { stories, projects } = get().data;
        const maxOrder = new Map<string, number>();
        for (const s of stories) if (!s.archivedAt) maxOrder.set(s.columnId, Math.max(maxOrder.get(s.columnId) ?? 0, s.order));
        const validCol = new Map(projects.map((p) => [p.id, new Set(p.columns.map((c) => c.id))]));
        const t = now();
        mutate((d) => ({
          ...d,
          stories: d.stories.map((s) => {
            if (!set_.has(s.id) || !s.archivedAt) return s;
            const project = d.projects.find((p) => p.id === s.projectId);
            const columnId = validCol.get(s.projectId)?.has(s.columnId) ? s.columnId : (project?.columns[0]?.id ?? s.columnId);
            const order = (maxOrder.get(columnId) ?? 0) + 1000;
            maxOrder.set(columnId, order);
            return { ...s, columnId, order, archivedAt: null, updatedAt: t };
          }),
        }));
      },

      addComment(storyId, text, author) {
        const story = get().data.stories.find((s) => s.id === storyId);
        if (!story) throw new Error('Story not found');
        const body = text.trim();
        if (!body) throw new Error('A comment needs some text');
        const t = now();
        const comment: Comment = { id: uid(), storyId, projectId: story.projectId, text: body, author: author ?? get().actor, createdAt: t, updatedAt: t };
        mutate((d) => ({ ...d, comments: [...d.comments, comment] }));
        return comment;
      },

      updateComment(id, text) {
        const body = text.trim();
        if (!body) return;
        mutate((d) => ({ ...d, comments: d.comments.map((c) => (c.id === id && c.text !== body ? { ...c, text: body, updatedAt: now() } : c)) }));
      },

      deleteComment(id) {
        mutate((d) => ({ ...d, comments: d.comments.filter((c) => c.id !== id) }));
      },

      createEpic(projectId, input) {
        const siblings = get().data.epics.filter((e) => e.projectId === projectId);
        const t = now();
        const epic: Epic = {
          description: { ...EMPTY_RICH_TEXT },
          color: PROJECT_COLORS[siblings.length % PROJECT_COLORS.length],
          startDate: null,
          dueDate: null,
          order: siblings.length ? Math.max(...siblings.map((e) => e.order)) + 1 : 0,
          ...input,
          name: input.name.trim() || 'Untitled epic',
          id: uid(),
          projectId,
          createdAt: t,
          updatedAt: t,
        };
        mutate((d) => ({ ...d, epics: [...d.epics, epic] }));
        return epic;
      },

      updateEpic(id, patch) {
        mutate((d) => ({
          ...d,
          epics: d.epics.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: now() } : e)),
        }));
      },

      deleteEpic(id) {
        mutate((d) => ({
          ...d,
          epics: d.epics.filter((e) => e.id !== id),
          stories: d.stories.map((s) => (s.epicId === id ? { ...s, epicId: null } : s)),
        }));
      },

      createNote(projectId, input) {
        const t = now();
        const note: Note = {
          id: uid(),
          projectId,
          title: input?.title ?? '',
          content: input?.content ?? [],
          excerpt: input?.excerpt ?? '',
          pinned: false,
          createdAt: t,
          updatedAt: t,
        };
        mutate((d) => ({ ...d, notes: [note, ...d.notes] }));
        return note;
      },

      updateNote(id, patch) {
        mutate((d) => ({
          ...d,
          notes: d.notes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: now() } : n)),
        }));
      },

      setNotePinned(id, pinned) {
        // Pinning doesn't count as an edit, so updatedAt is left alone.
        mutate((d) => ({ ...d, notes: d.notes.map((n) => (n.id === id ? { ...n, pinned } : n)) }));
      },

      duplicateNote(id) {
        const src = get().data.notes.find((n) => n.id === id);
        if (!src) return null;
        return get().createNote(src.projectId, {
          title: src.title ? `${src.title} (copy)` : '',
          content: JSON.parse(JSON.stringify(src.content)),
          excerpt: src.excerpt,
        });
      },

      deleteNote(id) {
        mutate((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
      },
    };
  });

  // Debounced persistence of the data slice.
  store.subscribe((state, prev) => {
    if (!state.hydrated || state.data === prev.data) return;
    pending = state.data;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void writeNow().catch((err) => console.error('[boardpond] failed to save', err));
    }, delay);
  });

  return store;
}
