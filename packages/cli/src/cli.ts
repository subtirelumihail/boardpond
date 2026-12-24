import {
  createAppStore,
  epicProgress,
  mergeData,
  normalizeData,
  LABEL_COLORS,
  subtasksOf,
  PRIORITIES,
  sanitizeKey,
  sortByOrder,
  STORY_TYPES,
  storyKey,
  actorName,
  type Actor,
  type AppState,
  type Comment,
  type HistoryEntry,
  type ColumnKind,
  type Epic,
  type Priority,
  type Project,
  type RichText,
  type Story,
  type StoryType,
} from '@boardpond/core';
import { parseArgs, type Parsed } from './args';
import { fileStorage, loaded, resolveDataFile } from './data';
import { host } from './host';
import { HELP } from './help';

class CliError extends Error {}
const fail = (msg: string): never => {
  throw new CliError(msg);
};

/* ------------------------------------------------------------------ */
/* context                                                             */
/* ------------------------------------------------------------------ */

interface Ctx {
  s: AppState;
  args: Parsed;
  json: boolean;
  file: string;
  out: (text: string) => void;
  /** Indent JSON for people; agents (MCP) get it compact. */
  indent: number;
}

const flag = (c: Ctx, name: string): string | undefined => {
  const v = c.args.flags[name];
  if (v === true) fail(`--${name} needs a value`);
  return v as string | undefined;
};
const has = (c: Ctx, name: string) => c.args.flags[name] !== undefined;
/** "none" / "" clears an optional value. */
const isNone = (v: string) => ['none', 'null', ''].includes(v.trim().toLowerCase());

function readText(v: string): string {
  if (v === '-') return host().readStdin();
  // @path reads a file; text that merely starts with @ (like "@sam please check") is kept as it is.
  if (v.startsWith('@') && !/\s/.test(v)) {
    const file = host().readFile(v.slice(1));
    if (file != null) return file;
  }
  return v.replace(/\\n/g, '\n');
}
/** Descriptions are stored as markdown text; the app renders it as rich text when opened. */
const richText = (v: string): RichText => ({ blocks: [], text: readText(v) });

function date(v: string, name: string): string | null {
  if (isNone(v)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(`--${name} must be YYYY-MM-DD (or "none")`);
  return v;
}

/* ------------------------------------------------------------------ */
/* lookups                                                             */
/* ------------------------------------------------------------------ */

function findProject(c: Ctx, ref?: string): Project {
  const projects = sortByOrder(c.s.data.projects);
  if (!projects.length) fail('No projects yet. Create one: boardpond project create "My project" --key KEY');
  if (!ref) {
    if (projects.length === 1) return projects[0];
    fail(`Several projects exist; pass --project <KEY>. Available: ${projects.map((p) => p.key).join(', ')}`);
  }
  const r = ref!.trim().toLowerCase();
  return (
    projects.find((p) => p.id === ref || (p.key ?? "").toLowerCase() === r) ??
    projects.find((p) => (p.name ?? "").toLowerCase() === r) ??
    fail(`Project "${ref}" not found. Available: ${projects.map((p) => `${p.key} (${p.name})`).join(', ')}`)
  );
}

const KIND_ALIASES: Record<string, ColumnKind> = {
  backlog: 'backlog', todo: 'todo', 'to do': 'todo', 'to-do': 'todo',
  doing: 'doing', 'in progress': 'doing', progress: 'doing', inprogress: 'doing', done: 'done',
};

function findColumn(project: Project, ref: string) {
  const r = ref.trim().toLowerCase();
  const byName = project.columns.find((col) => col.name.toLowerCase() === r || col.id === ref);
  if (byName) return byName;
  const kind = KIND_ALIASES[r];
  const byKind = kind && project.columns.find((col) => col.kind === kind);
  return byKind || fail(`Column "${ref}" not found in ${project.key}. Columns: ${project.columns.map((x) => x.name).join(', ')}`);
}

function parseKind(v: string): ColumnKind {
  return KIND_ALIASES[v.trim().toLowerCase()] ?? fail(`--type must be one of: backlog, todo, doing, done`);
}

function findStory(c: Ctx, ref: string): Story {
  const m = /^([A-Za-z][A-Za-z0-9]*)-(\d+)$/.exec(ref.trim());
  if (m) {
    const project = c.s.data.projects.find((p) => p.key === m[1].toUpperCase());
    const st = project && c.s.data.stories.find((x) => x.projectId === project.id && x.number === Number(m[2]));
    if (st) return st;
  }
  return c.s.data.stories.find((x) => x.id === ref) ?? fail(`Story "${ref}" not found (use an ID like WEB-12)`);
}

function findEpic(c: Ctx, ref: string, project?: Project): Epic {
  const r = ref.trim().toLowerCase();
  const pool = project ? c.s.data.epics.filter((e) => e.projectId === project.id) : c.s.data.epics;
  const byId = c.s.data.epics.find((e) => e.id === ref);
  if (byId) return byId;
  const byName = pool.filter((e) => e.name.toLowerCase() === r);
  if (byName.length === 1) return byName[0];
  if (byName.length > 1) fail(`Several epics are named "${ref}"; use its id or pass --project`);
  return fail(`Epic "${ref}" not found${project ? ` in ${project.key}` : ''}. Epics: ${pool.map((e) => e.name).join(', ') || '(none)'}`);
}

function epicIdFor(c: Ctx, project: Project, v: string): string | null {
  if (isNone(v)) return null;
  return findEpic(c, v, project).id;
}

/** Label names → ids; unknown labels are created. */
function labelIds(c: Ctx, project: Project, csv: string): string[] {
  const names = csv.split(',').map((x) => x.trim()).filter(Boolean);
  return names.map((name) => {
    const fresh = c.s.data.projects.find((p) => p.id === project.id)!;
    const found = fresh.labels.find((l) => l.name.toLowerCase() === name.toLowerCase() || l.id === name);
    return found ? found.id : c.s.addLabel(project.id, { name, color: LABEL_COLORS[fresh.labels.length % LABEL_COLORS.length] }).id;
  });
}

function parsePriority(v: string): Priority {
  const p = PRIORITIES.find((x) => x.value === v.toLowerCase());
  return p ? p.value : fail(`--priority must be one of: ${PRIORITIES.map((x) => x.value).join(', ')}`);
}
function parseType(v: string, flagName = '--type'): StoryType {
  const t = STORY_TYPES.find((x) => x.value === v.toLowerCase());
  return t ? t.value : fail(`${flagName} must be one of: ${STORY_TYPES.map((x) => x.value).join(', ')}`);
}

/* ------------------------------------------------------------------ */
/* serialisation                                                       */
/* ------------------------------------------------------------------ */

function attachmentPath(dataFile: string, id: string) {
  const sep = dataFile.includes('\\') && !dataFile.includes('/') ? '\\' : '/';
  const dir = dataFile.slice(0, Math.max(0, dataFile.lastIndexOf(sep)));
  return [dir, 'attachments', id.replace(/[^a-z0-9-]/gi, '')].join(sep);
}

function storyOut(c: Ctx, st: Story) {
  const project = c.s.data.projects.find((p) => p.id === st.projectId);
  const col = project?.columns.find((x) => x.id === st.columnId);
  const epic = st.epicId ? c.s.data.epics.find((e) => e.id === st.epicId) : undefined;
  const parent = st.parentId ? c.s.data.stories.find((x) => x.id === st.parentId) : undefined;
  const subs = subtasksOf(c.s.data.stories, st.id, project);
  return {
    id: storyKey(project, st),
    uid: st.id,
    project: project?.key,
    title: st.title,
    column: col?.name ?? null,
    status: col?.kind ?? null,
    type: st.type,
    priority: st.priority,
    labels: project?.labels.filter((l) => st.labelIds.includes(l.id)).map((l) => l.name) ?? [],
    epic: epic ? { id: epic.id, name: epic.name } : null,
    parent: parent ? storyKey(project, parent) : null,
    subtasks: subs.map((x) => ({ id: storyKey(project, x), title: x.title, status: project?.columns.find((col) => col.id === x.columnId)?.kind ?? null })),
    dueDate: st.dueDate,
    archived: !!st.archivedAt,
    // The file sits next to the data file (desktop app), so an AI agent can open it.
    attachments: (st.attachments ?? []).map((a) => ({ name: a.name, type: a.type, size: a.size, path: attachmentPath(c.file, a.id) })),
    description: st.description.text,
    comments: c.s.data.comments.filter((x) => x.storyId === st.id).sort((a, b) => a.createdAt - b.createdAt).map(commentOut),
    createdAt: new Date(st.createdAt).toISOString(),
    updatedAt: new Date(st.updatedAt).toISOString(),
  };
}

/** What `story list` returns by default: enough to pick a story, without descriptions (they can be long). */
function storyBrief(c: Ctx, st: Story) {
  const project = c.s.data.projects.find((p) => p.id === st.projectId);
  const col = project?.columns.find((x) => x.id === st.columnId);
  const epic = st.epicId ? c.s.data.epics.find((e) => e.id === st.epicId) : undefined;
  const parent = st.parentId ? c.s.data.stories.find((x) => x.id === st.parentId) : undefined;
  const subs = c.s.data.stories.filter((x) => x.parentId === st.id && !x.archivedAt);
  const doneCols = new Set(project?.columns.filter((x) => x.kind === 'done').map((x) => x.id));
  return {
    id: storyKey(project, st),
    title: st.title,
    column: col?.name ?? null,
    status: col?.kind ?? null,
    type: st.type,
    priority: st.priority,
    labels: project?.labels.filter((l) => st.labelIds.includes(l.id)).map((l) => l.name) ?? [],
    epic: epic?.name ?? null,
    parent: parent ? storyKey(project, parent) : null,
    subtasks: subs.length ? { done: subs.filter((x) => doneCols.has(x.columnId)).length, total: subs.length } : null,
    comments: c.s.data.comments.filter((x) => x.storyId === st.id).length,
    dueDate: st.dueDate,
    archived: !!st.archivedAt,
  };
}

/** `--comment "…"` on move/update: why the story changed and what was done, as a comment by the same actor. */
function addMoveComment(c: Ctx, storyId: string) {
  const text = flag(c, 'comment');
  if (text !== undefined && readText(text).trim()) c.s.addComment(storyId, readText(text));
}

const iso = (t: number) => new Date(t).toISOString();

function commentOut(cm: Comment) {
  return { id: cm.id, author: actorName(cm.author), authorKind: cm.author.kind, text: cm.text, createdAt: iso(cm.createdAt), ...(cm.updatedAt !== cm.createdAt ? { editedAt: iso(cm.updatedAt) } : {}) };
}

function historyOut(h: HistoryEntry) {
  return { at: iso(h.updatedAt ?? h.at), by: actorName(h.actor), byKind: h.actor.kind, action: h.action, changes: h.changes };
}

function historyLine(o: ReturnType<typeof historyOut>) {
  const what = o.changes.length
    ? o.changes.map((x) => (x.field === 'description' ? 'description edited' : `${x.field}: ${x.from ?? '—'} → ${x.to ?? '—'}`)).join('; ')
    : o.action;
  return `${o.at.replace('T', ' ').slice(0, 16)}  ${pad(o.by, 14)} ${what}`;
}

function epicOut(c: Ctx, e: Epic) {
  const project = c.s.data.projects.find((p) => p.id === e.projectId);
  const progress = epicProgress(e, c.s.data.stories, project);
  return {
    id: e.id,
    project: project?.key,
    name: e.name,
    color: e.color,
    startDate: e.startDate,
    dueDate: e.dueDate,
    progress,
    stories: c.s.data.stories.filter((s) => s.epicId === e.id).map((s) => storyKey(project, s)),
    description: e.description.text,
    createdAt: new Date(e.createdAt).toISOString(),
    updatedAt: new Date(e.updatedAt).toISOString(),
  };
}

function projectOut(c: Ctx, p: Project) {
  const stories = c.s.data.stories.filter((s) => s.projectId === p.id);
  return {
    id: p.id,
    key: p.key,
    name: p.name,
    color: p.color,
    defaultType: p.defaultStoryType ?? 'task',
    nextStoryId: `${p.key}-${p.nextNumber}`,
    columns: p.columns.map((col) => ({ name: col.name, type: col.kind, stories: stories.filter((s) => s.columnId === col.id && !s.archivedAt).length })),
    labels: p.labels.map((l) => ({ name: l.name, color: l.color })),
    stories: stories.filter((s) => !s.archivedAt).length,
    archivedStories: stories.filter((s) => s.archivedAt).length,
    epics: c.s.data.epics.filter((e) => e.projectId === p.id).length,
  };
}

/* ------------------------------------------------------------------ */
/* output                                                              */
/* ------------------------------------------------------------------ */

function print(c: Ctx, data: unknown, human: () => string) {
  c.out(c.json ? JSON.stringify(data, null, c.indent || undefined) + '\n' : human() + '\n');
}

const pad = (s: string, n: number) => (s.length >= n ? s : s + ' '.repeat(n - s.length));

function storyLine(o: ReturnType<typeof storyOut>) {
  const bits = [o.column ?? '', o.parent ? `sub task of ${o.parent}` : '', o.subtasks.length ? `${o.subtasks.filter((x) => x.status === 'done').length}/${o.subtasks.length} sub tasks` : '', o.priority !== 'none' ? o.priority : '', o.labels.length ? `[${o.labels.join(', ')}]` : '', o.epic ? `epic: ${o.epic.name}` : '', o.dueDate ? `due ${o.dueDate}` : '', o.archived ? '(archived)' : '']
    .filter(Boolean)
    .join('  ');
  return `${pad(o.id, 9)} ${o.title}${bits ? `   — ${bits}` : ''}`;
}

function storyDetail(o: ReturnType<typeof storyOut>) {
  return [
    `${o.id}  ${o.title}`,
    `  column:   ${o.column}${o.archived ? ' (archived)' : ''}`,
    `  type:     ${o.type}`,
    `  priority: ${o.priority}`,
    `  labels:   ${o.labels.join(', ') || '—'}`,
    `  epic:     ${o.epic?.name ?? '—'}`,
    o.parent ? `  parent:   ${o.parent}` : '',
    `  due:      ${o.dueDate ?? '—'}`,
    o.subtasks.length
      ? `  sub tasks (${o.subtasks.filter((x) => x.status === 'done').length}/${o.subtasks.length} done):\n${o.subtasks.map((x) => `    [${x.status === 'done' ? 'x' : ' '}] ${pad(x.id, 9)} ${x.title}`).join('\n')}`
      : '',
    o.description.trim() ? `\n${o.description.trim()}` : '',
    o.comments.length ? `\ncomments:\n${o.comments.map((x) => `  ${x.createdAt.replace('T', ' ').slice(0, 16)}  ${x.author}: ${x.text.replace(/\n/g, '\n    ')}`).join('\n')}` : '',
  ]
    .filter((x) => x !== '')
    .join('\n');
}

function epicLine(o: ReturnType<typeof epicOut>) {
  return `${pad(o.name, 28)} ${pad(`${o.progress.percent}%`, 5)} ${o.progress.done}/${o.progress.total} done${o.dueDate ? `   deadline ${o.dueDate}` : ''}   id: ${o.id}`;
}

/* ------------------------------------------------------------------ */
/* commands                                                            */
/* ------------------------------------------------------------------ */

type Handler = (c: Ctx, rest: string[]) => void;

const need = (v: string | undefined, what: string): string => (v && v.trim() ? v : fail(`Missing ${what}`));
const confirmDelete = (c: Ctx, what: string) => {
  if (!has(c, 'yes')) fail(`Refusing to delete ${what} without --yes`);
};

const commands: Record<string, Record<string, Handler>> = {
  project: {
    list(c) {
      const list = sortByOrder(c.s.data.projects).map((p) => projectOut(c, p));
      print(c, list, () => (list.length ? list.map((p) => `${pad(p.key, 7)} ${pad(p.name, 26)} ${p.stories} stories, ${p.epics} epics   next: ${p.nextStoryId}`).join('\n') : 'No projects.'));
    },
    show(c, [ref]) {
      const p = findProject(c, ref ?? flag(c, 'project'));
      const o = projectOut(c, p);
      print(c, o, () =>
        [
          `${o.key}  ${o.name}   (next story: ${o.nextStoryId})`,
          `  columns: ${o.columns.map((x) => `${x.name} [${x.type}] ${x.stories}`).join(' | ')}`,
          `  labels:  ${o.labels.map((l) => l.name).join(', ') || '—'}`,
          `  ${o.stories} stories, ${o.archivedStories} archived, ${o.epics} epics`,
        ].join('\n'),
      );
    },
    create(c, [name]) {
      const n = need(name ?? flag(c, 'name'), 'project name: boardpond project create "Name" [--key KEY]');
      const key = flag(c, 'key');
      if (key && !c.s.isKeyAvailable(key)) fail(`Key "${sanitizeKey(key)}" is invalid or already used`);
      const prevActive = c.s.data.settings.activeProjectId;
      const p = c.s.createProject({ name: n, key, color: flag(c, 'color') });
      if (prevActive) c.s.updateSettings({ activeProjectId: prevActive }); // don't switch the app's open project
      print(c, projectOut(c, p), () => `Created project ${p.key} (${p.name}). Stories will be ${p.key}-1, ${p.key}-2, …`);
    },
    update(c, [ref]) {
      const p = findProject(c, ref ?? flag(c, 'project'));
      const key = flag(c, 'key');
      if (key && !c.s.isKeyAvailable(key, p.id)) fail(`Key "${sanitizeKey(key)}" is invalid or already used`);
      const defaultType = flag(c, 'default-type');
      c.s.updateProject(p.id, { name: flag(c, 'name'), key, color: flag(c, 'color'), defaultStoryType: defaultType ? parseType(defaultType, '--default-type') : undefined });
      const fresh = c.s.data.projects.find((x) => x.id === p.id)!;
      print(c, projectOut(c, fresh), () => `Updated project ${fresh.key} (${fresh.name})`);
    },
    delete(c, [ref]) {
      const p = findProject(c, need(ref ?? flag(c, 'project'), 'project'));
      confirmDelete(c, `project ${p.key} and all its stories, epics and notes`);
      c.s.deleteProject(p.id);
      print(c, { deleted: p.key }, () => `Deleted project ${p.key}`);
    },
  },

  column: {
    list(c) {
      const p = findProject(c, flag(c, 'project'));
      print(c, projectOut(c, p).columns, () => p.columns.map((x) => `${pad(x.name, 18)} [${x.kind}]`).join('\n'));
    },
    add(c, [name]) {
      const p = findProject(c, flag(c, 'project'));
      const pos = flag(c, 'position');
      const col = c.s.addColumn(p.id, need(name, 'column name'), flag(c, 'type') ? parseKind(flag(c, 'type')!) : 'todo', pos ? Number(pos) - 1 : undefined);
      print(c, col, () => `Added column "${col.name}" [${col.kind}] to ${p.key}`);
    },
    update(c, [ref]) {
      const p = findProject(c, flag(c, 'project'));
      const col = findColumn(p, need(ref, 'column'));
      c.s.updateColumn(p.id, col.id, { ...(flag(c, 'name') ? { name: flag(c, 'name')! } : {}), ...(flag(c, 'type') ? { kind: parseKind(flag(c, 'type')!) } : {}) });
      const pos = flag(c, 'position');
      if (pos) {
        const fresh = c.s.data.projects.find((x) => x.id === p.id)!;
        c.s.moveColumn(p.id, col.id, Number(pos) - 1 - fresh.columns.findIndex((x) => x.id === col.id));
      }
      print(c, { updated: col.id }, () => `Updated column "${flag(c, 'name') ?? col.name}"`);
    },
    archive(c, [ref]) {
      const p = findProject(c, flag(c, 'project'));
      const col = findColumn(p, need(ref, 'column'));
      const n = c.s.archiveColumn(p.id, col.id);
      print(c, { archived: n }, () => `Archived ${n} ${n === 1 ? "story" : "stories"} from "${col.name}"`);
    },
    delete(c, [ref]) {
      const p = findProject(c, flag(c, 'project'));
      const col = findColumn(p, need(ref, 'column'));
      if (p.columns.length <= 1) fail('A project needs at least one column');
      confirmDelete(c, `column "${col.name}" (its stories move to another column)`);
      c.s.deleteColumn(p.id, col.id);
      print(c, { deleted: col.name }, () => `Deleted column "${col.name}"`);
    },
  },

  label: {
    list(c) {
      const p = findProject(c, flag(c, 'project'));
      print(c, p.labels, () => p.labels.map((l) => `${pad(l.name, 20)} ${l.color}`).join('\n') || 'No labels.');
    },
    create(c, [name]) {
      const p = findProject(c, flag(c, 'project'));
      const l = c.s.addLabel(p.id, { name: need(name, 'label name'), color: flag(c, 'color') ?? LABEL_COLORS[p.labels.length % LABEL_COLORS.length] });
      print(c, l, () => `Created label "${l.name}" in ${p.key}`);
    },
    update(c, [ref]) {
      const p = findProject(c, flag(c, 'project'));
      const l = p.labels.find((x) => x.name.toLowerCase() === need(ref, 'label').toLowerCase() || x.id === ref) ?? fail(`Label "${ref}" not found`);
      c.s.updateLabel(p.id, l.id, { ...(flag(c, 'name') ? { name: flag(c, 'name')! } : {}), ...(flag(c, 'color') ? { color: flag(c, 'color')! } : {}) });
      print(c, { updated: l.id }, () => `Updated label "${l.name}"`);
    },
    delete(c, [ref]) {
      const p = findProject(c, flag(c, 'project'));
      const l = p.labels.find((x) => x.name.toLowerCase() === need(ref, 'label').toLowerCase() || x.id === ref) ?? fail(`Label "${ref}" not found`);
      confirmDelete(c, `label "${l.name}"`);
      c.s.deleteLabel(p.id, l.id);
      print(c, { deleted: l.name }, () => `Deleted label "${l.name}"`);
    },
  },

  story: {
    list(c) {
      const pref = flag(c, 'project');
      const projects = pref ? [findProject(c, pref)] : c.s.data.projects;
      let list = c.s.data.stories.filter((s) => projects.some((p) => p.id === s.projectId));
      if (has(c, 'archived')) list = list.filter((s) => s.archivedAt);
      else if (!has(c, 'all')) list = list.filter((s) => !s.archivedAt);
      const colRef = flag(c, 'column');
      if (colRef) list = list.filter((s) => s.columnId === findColumn(c.s.data.projects.find((p) => p.id === s.projectId)!, colRef).id);
      const epicRef = flag(c, 'epic');
      if (epicRef) list = isNone(epicRef) ? list.filter((s) => !s.epicId) : list.filter((s) => s.epicId === findEpic(c, epicRef, pref ? projects[0] : undefined).id);
      const parentRef = flag(c, 'parent');
      if (parentRef) list = isNone(parentRef) ? list.filter((s) => !s.parentId) : list.filter((s) => s.parentId === findStory(c, parentRef).id);
      const label = flag(c, 'label')?.toLowerCase();
      if (label) list = list.filter((s) => c.s.data.projects.find((p) => p.id === s.projectId)!.labels.some((l) => s.labelIds.includes(l.id) && l.name.toLowerCase() === label));
      const pri = flag(c, 'priority');
      if (pri) list = list.filter((s) => s.priority === parsePriority(pri));
      const q = flag(c, 'search')?.toLowerCase();
      if (q) list = list.filter((s) => `${s.title} ${s.description.text}`.toLowerCase().includes(q));
      // board order: project, column, position
      const colIdx = (s: Story) => c.s.data.projects.find((p) => p.id === s.projectId)!.columns.findIndex((x) => x.id === s.columnId);
      list = [...list].sort((a, b) => a.projectId.localeCompare(b.projectId) || colIdx(a) - colIdx(b) || a.order - b.order);
      const limit = flag(c, 'limit');
      if (limit !== undefined) {
        const n = Number(limit);
        if (!Number.isInteger(n) || n < 1) fail('--limit must be a whole number above 0');
        list = list.slice(0, n);
      }
      // JSON is short by default (no descriptions or sub task lists) to keep an agent's context small; --full gives everything.
      if (c.json && !has(c, 'full')) {
        print(c, list.map((s) => storyBrief(c, s)), () => '');
        return;
      }
      const out = list.map((s) => storyOut(c, s));
      print(c, out, () => (out.length ? out.map(storyLine).join('\n') : 'No stories.'));
    },
    show(c, [ref]) {
      const o = storyOut(c, findStory(c, need(ref, 'story ID, e.g. WEB-12')));
      print(c, o, () => storyDetail(o));
    },
    comment(c, [ref, text]) {
      const st = findStory(c, need(ref, 'story ID'));
      const body = readText(need(text ?? flag(c, 'text'), 'comment text: boardpond story comment WEB-12 "Text" (or - to read stdin)'));
      if (!body.trim()) fail('The comment is empty');
      const cm = c.s.addComment(st.id, body);
      const o = commentOut(cm);
      print(c, { story: storyKey(c.s.data.projects.find((p) => p.id === st.projectId), st), ...o }, () => `Commented on ${storyKey(c.s.data.projects.find((p) => p.id === st.projectId), st)} as ${o.author}`);
    },
    comments(c, [ref]) {
      const st = findStory(c, need(ref, 'story ID'));
      const out = c.s.data.comments.filter((x) => x.storyId === st.id).sort((a, b) => a.createdAt - b.createdAt).map(commentOut);
      print(c, out, () => (out.length ? out.map((x) => `${x.createdAt.replace('T', ' ').slice(0, 16)}  ${x.author}: ${x.text}`).join('\n') : 'No comments.'));
    },
    history(c, [ref]) {
      const st = findStory(c, need(ref, 'story ID'));
      let out = c.s.data.history.filter((h) => h.storyId === st.id).map(historyOut);
      const limit = flag(c, 'limit');
      if (limit !== undefined) out = out.slice(-Math.max(1, Number(limit) || 1));
      print(c, out, () => (out.length ? out.map(historyLine).join('\n') : 'No history yet.'));
    },
    add(c, [title]) {
      const parentRef = flag(c, 'parent');
      const parent = parentRef && !isNone(parentRef) ? findStory(c, parentRef) : undefined;
      // A sub task goes in its parent's project, so --project is optional with --parent.
      const p = parent ? c.s.data.projects.find((x) => x.id === parent.projectId)! : findProject(c, flag(c, 'project'));
      if (parent) {
        const problem = c.s.parentProblem(parent.id);
        if (problem) fail(problem);
      }
      const t = need(title ?? flag(c, 'title'), 'story title: boardpond story add "Title" --project KEY');
      const st = c.s.createStory(p.id, {
        title: t,
        ...(parent ? { parentId: parent.id } : {}),
        ...(flag(c, 'column') ? { columnId: findColumn(p, flag(c, 'column')!).id } : {}),
        ...(flag(c, 'description') ? { description: richText(flag(c, 'description')!) } : {}),
        ...(flag(c, 'type') ? { type: parseType(flag(c, 'type')!) } : {}),
        ...(flag(c, 'priority') ? { priority: parsePriority(flag(c, 'priority')!) } : {}),
        ...(flag(c, 'labels') ? { labelIds: labelIds(c, p, flag(c, 'labels')!) } : {}),
        ...(flag(c, 'epic') ? { epicId: epicIdFor(c, p, flag(c, 'epic')!) } : {}),
        ...(flag(c, 'due') ? { dueDate: date(flag(c, 'due')!, 'due') } : {}),
      });
      const o = storyOut(c, c.s.data.stories.find((x) => x.id === st.id)!);
      print(c, o, () => `Created ${o.id}: ${o.title}  (${o.column})`);
    },
    update(c, [ref]) {
      const st = findStory(c, need(ref, 'story ID'));
      const p = c.s.data.projects.find((x) => x.id === st.projectId)!;
      const patch: Parameters<AppState['updateStory']>[1] = {};
      if (flag(c, 'title')) patch.title = flag(c, 'title')!;
      if (flag(c, 'description') !== undefined) patch.description = richText(flag(c, 'description')!);
      if (flag(c, 'type')) patch.type = parseType(flag(c, 'type')!);
      if (flag(c, 'priority')) patch.priority = parsePriority(flag(c, 'priority')!);
      if (flag(c, 'epic') !== undefined) patch.epicId = epicIdFor(c, p, flag(c, 'epic')!);
      if (flag(c, 'due') !== undefined) patch.dueDate = date(flag(c, 'due')!, 'due');
      if (flag(c, 'labels') !== undefined) patch.labelIds = isNone(flag(c, 'labels')!) ? [] : labelIds(c, p, flag(c, 'labels')!);
      if (flag(c, 'add-labels')) patch.labelIds = Array.from(new Set([...(patch.labelIds ?? st.labelIds), ...labelIds(c, p, flag(c, 'add-labels')!)]));
      if (flag(c, 'remove-labels')) {
        const remove = new Set(flag(c, 'remove-labels')!.split(',').map((x) => x.trim().toLowerCase()));
        patch.labelIds = (patch.labelIds ?? st.labelIds).filter((id) => !remove.has(p.labels.find((l) => l.id === id)?.name.toLowerCase() ?? ''));
      }
      const parentRef = flag(c, 'parent');
      if (parentRef !== undefined) {
        const problem = c.s.setStoryParent(st.id, isNone(parentRef) ? null : findStory(c, parentRef).id);
        if (problem) fail(problem);
      }
      if (Object.keys(patch).length) c.s.updateStory(st.id, patch);
      if (flag(c, 'column')) c.s.moveStory(st.id, findColumn(p, flag(c, 'column')!).id, Number.MAX_SAFE_INTEGER);
      addMoveComment(c, st.id);
      const o = storyOut(c, c.s.data.stories.find((x) => x.id === st.id)!);
      print(c, o, () => `Updated ${o.id}\n${storyDetail(o)}`);
    },
    move(c, [ref, column]) {
      const st = findStory(c, need(ref, 'story ID'));
      const p = c.s.data.projects.find((x) => x.id === st.projectId)!;
      c.s.moveStory(st.id, findColumn(p, need(column ?? flag(c, 'column'), 'target column')).id, Number.MAX_SAFE_INTEGER);
      addMoveComment(c, st.id);
      const o = storyOut(c, c.s.data.stories.find((x) => x.id === st.id)!);
      print(c, o, () => `Moved ${o.id} to ${o.column}`);
    },
    archive(c, refs) {
      const ids = refs.map((r) => findStory(c, r).id);
      if (!ids.length) fail('Pass one or more story IDs');
      c.s.archiveStories(ids);
      print(c, { archived: refs }, () => `Archived ${refs.join(', ')}`);
    },
    duplicate(c, refs) {
      const ids = refs.map((r) => findStory(c, r).id);
      if (!ids.length) fail('Pass one or more story IDs');
      const to = flag(c, 'to') ?? flag(c, 'project');
      const target = to ? findProject(c, to) : undefined;
      const copies = c.s.duplicateStories(ids, { projectId: target?.id, withSubtasks: !has(c, 'no-subtasks') });
      const out = copies.map((st) => storyOut(c, c.s.data.stories.find((x) => x.id === st.id)!));
      print(c, out, () => out.map((o, i) => `Duplicated ${refs[i]} → ${o.id}${o.subtasks.length ? ` (with ${o.subtasks.length} sub task${o.subtasks.length === 1 ? '' : 's'})` : ''}`).join('\n'));
    },
    unarchive(c, refs) {
      const ids = refs.map((r) => findStory(c, r).id);
      if (!ids.length) fail('Pass one or more story IDs');
      c.s.unarchiveStories(ids);
      print(c, { restored: refs }, () => `Restored ${refs.join(', ')} to the board`);
    },
    delete(c, refs) {
      const ids = refs.map((r) => findStory(c, r).id);
      if (!ids.length) fail('Pass one or more story IDs');
      confirmDelete(c, refs.join(', '));
      c.s.deleteStories(ids);
      print(c, { deleted: refs }, () => `Deleted ${refs.join(', ')}`);
    },
  },

  epic: {
    list(c) {
      const pref = flag(c, 'project');
      const projects = pref ? [findProject(c, pref)] : c.s.data.projects;
      const list = sortByOrder(c.s.data.epics.filter((e) => projects.some((p) => p.id === e.projectId))).map((e) => epicOut(c, e));
      print(c, list, () => (list.length ? list.map(epicLine).join('\n') : 'No epics.'));
    },
    show(c, [ref]) {
      const pref = flag(c, 'project');
      const o = epicOut(c, findEpic(c, need(ref, 'epic name or id'), pref ? findProject(c, pref) : undefined));
      print(c, o, () =>
        [
          `${o.name}  (${o.project})  id: ${o.id}`,
          `  progress: ${o.progress.percent}%  (${o.progress.done}/${o.progress.total} done, ${o.progress.inProgress} in progress)`,
          `  start:    ${o.startDate ?? '—'}`,
          `  deadline: ${o.dueDate ?? '—'}`,
          `  stories:  ${o.stories.join(', ') || '—'}`,
          o.description.trim() ? `\n${o.description.trim()}` : '',
        ]
          .filter((x) => x !== '')
          .join('\n'),
      );
    },
    create(c, [name]) {
      const p = findProject(c, flag(c, 'project'));
      const e = c.s.createEpic(p.id, {
        name: need(name ?? flag(c, 'name'), 'epic name: boardpond epic create "Name" --project KEY'),
        ...(flag(c, 'description') ? { description: richText(flag(c, 'description')!) } : {}),
        ...(flag(c, 'color') ? { color: flag(c, 'color')! } : {}),
        ...(flag(c, 'start') ? { startDate: date(flag(c, 'start')!, 'start') } : {}),
        ...(flag(c, 'due') ? { dueDate: date(flag(c, 'due')!, 'due') } : {}),
      });
      if (flag(c, 'stories')) c.s.updateStories(flag(c, 'stories')!.split(',').map((r) => findStory(c, r.trim()).id), { epicId: e.id });
      const o = epicOut(c, c.s.data.epics.find((x) => x.id === e.id)!);
      print(c, o, () => `Created epic "${o.name}" in ${o.project}  (id: ${o.id})`);
    },
    update(c, [ref]) {
      const pref = flag(c, 'project');
      const e = findEpic(c, need(ref, 'epic name or id'), pref ? findProject(c, pref) : undefined);
      const patch: Parameters<AppState['updateEpic']>[1] = {};
      if (flag(c, 'name')) patch.name = flag(c, 'name')!;
      if (flag(c, 'description') !== undefined) patch.description = richText(flag(c, 'description')!);
      if (flag(c, 'color')) patch.color = flag(c, 'color')!;
      if (flag(c, 'start') !== undefined) patch.startDate = date(flag(c, 'start')!, 'start');
      if (flag(c, 'due') !== undefined) patch.dueDate = date(flag(c, 'due')!, 'due');
      if (Object.keys(patch).length) c.s.updateEpic(e.id, patch);
      if (flag(c, 'add-stories')) c.s.updateStories(flag(c, 'add-stories')!.split(',').map((r) => findStory(c, r.trim()).id), { epicId: e.id });
      if (flag(c, 'remove-stories')) c.s.updateStories(flag(c, 'remove-stories')!.split(',').map((r) => findStory(c, r.trim()).id), { epicId: null });
      const o = epicOut(c, c.s.data.epics.find((x) => x.id === e.id)!);
      print(c, o, () => `Updated epic "${o.name}"  ${o.progress.percent}% (${o.progress.done}/${o.progress.total})`);
    },
    delete(c, [ref]) {
      const pref = flag(c, 'project');
      const e = findEpic(c, need(ref, 'epic name or id'), pref ? findProject(c, pref) : undefined);
      confirmDelete(c, `epic "${e.name}" (its stories stay, without an epic)`);
      c.s.deleteEpic(e.id);
      print(c, { deleted: e.name }, () => `Deleted epic "${e.name}"`);
    },
  },
};

// Friendly aliases
const NOUNS: Record<string, string> = { projects: 'project', stories: 'story', epics: 'epic', columns: 'column', labels: 'label' };
const VERBS: Record<string, string> = { copy: 'duplicate', clone: 'duplicate', ls: 'list', new: 'create', rm: 'delete', remove: 'delete', edit: 'update', get: 'show', view: 'show', restore: 'unarchive' };

/* ------------------------------------------------------------------ */
/* entry                                                               */
/* ------------------------------------------------------------------ */

/** Known AI coding agents, by an environment variable they set for the commands they run. */
const AGENT_ENV: [string, string][] = [
  ['CLAUDECODE', 'Claude Code'],
  ['GEMINI_CLI', 'Gemini CLI'],
];

/**
 * Who is running this command, for story history and comments: `--as "Name"`, then the MCP client
 * (`viaMcp`), then BOARDPOND_ACTOR, then a known agent's environment variable, else the command line.
 */
export function resolveActor(asFlag: string | undefined, viaMcp?: Actor): Actor {
  if (asFlag?.trim()) return { kind: 'agent', name: asFlag.trim() };
  if (viaMcp) return viaMcp;
  const env = host().env('BOARDPOND_ACTOR');
  if (env?.trim()) return { kind: 'agent', name: env.trim() };
  for (const [v, name] of AGENT_ENV) if (host().env(v)) return { kind: 'agent', name };
  return { kind: 'cli' };
}

/** Run one command. Output goes to `out`; returns the exit code (0 ok, 1 error). `actor`: who's calling (the MCP server passes its client). */
export async function runCli(argv: string[], emit: (text: string) => void = (t) => host().out(t), opts: { actor?: Actor; compact?: boolean } = {}): Promise<number> {
  const args = parseArgs(argv);
  // Output is held back until the change is saved, so a failed save never reports success.
  let buffered = '';
  const out = (t: string) => void (buffered += t);
  const json = args.flags.json === true;
  let locked: string | null = null;
  try {
    let [noun, verb, ...rest] = args.positional;
    noun = NOUNS[noun] ?? noun;
    verb = VERBS[verb] ?? verb;
    // `story add` vs `story create`: accept both everywhere
    if (verb === 'create' && noun === 'story') verb = 'add';
    if (verb === 'add' && (noun === 'project' || noun === 'epic' || noun === 'label')) verb = 'create';

    if (!noun || noun === 'help' || args.flags.help) {
      emit(HELP);
      return 0;
    }
    const file = resolveDataFile(typeof args.flags.data === 'string' ? args.flags.data : undefined);
    if (noun === 'where') {
      emit(json ? JSON.stringify({ dataFile: file }) + '\n' : file + '\n');
      return 0;
    }
    const group = commands[noun] ?? fail(`Unknown command "${noun}". Run: boardpond help`);
    const handler = group[verb ?? 'list'] ?? fail(`Unknown command "${noun} ${verb}". Available: ${Object.keys(group).join(', ')}`);

    // Hold the data file's lock from reading to writing, so concurrent commands (and the app) queue up.
    if (!host().lock(file)) fail('The data file is busy (another Boardpond command or the app is saving). Try again.');
    locked = file;
    const store = createAppStore(fileStorage(file));
    await store.getState().hydrate();
    store.getState().setActor(resolveActor(typeof args.flags.as === 'string' ? args.flags.as : undefined, opts.actor));
    const before = store.getState().data;
    handler({ s: new Proxy({} as AppState, { get: (_t, k) => (store.getState() as never)[k] }), args, json, file, out, indent: opts.compact ? 0 : 2 }, rest);
    if (store.getState().data !== before) {
      try {
        // Compare-and-merge: if the app saved while this command ran, keep its changes too.
        let data = store.getState().data;
        const disk = host().readFile(file);
        if (disk !== null && loaded.text !== null && disk !== loaded.text) {
          data = mergeData(normalizeData(JSON.parse(loaded.text)), data, normalizeData(JSON.parse(disk)), 'local');
        }
        host().writeFileAtomic(file, JSON.stringify(data));
      } catch (err) {
        fail(`Could not save ${file}: ${(err as Error)?.message ?? err}`);
      }
    }
    emit(buffered);
    return 0;
  } catch (err) {
    const msg = err instanceof CliError ? err.message : ((err as Error)?.message ?? String(err));
    if (json) emit(JSON.stringify({ error: msg }) + '\n');
    else host().err(`error: ${msg}\n`);
    return 1;
  } finally {
    if (locked) host().unlock(locked);
  }
}
