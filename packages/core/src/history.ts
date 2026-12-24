/**
 * Story history: every change to a story (from the app, the CLI or an AI agent through MCP) becomes an
 * entry saying when, who and what changed. Entries are worked out by comparing the data before and after
 * a change, so every store action is covered without each one having to log itself.
 */
import { storyKey, uid } from './ids';
import type { Actor, AppData, HistoryChange, HistoryEntry, HistoryField, Story } from './types';

/** Text edits by the same person this close together are folded into one entry (typing a description saves often). */
const FOLD_MS = 10 * 60 * 1000;
/** Oldest entries of a story are dropped past this many, so the data file doesn't grow forever. */
export const HISTORY_LIMIT = 200;

const TEXT_FIELDS: HistoryField[] = ['title', 'description'];

const sameActor = (a: Actor, b: Actor) => a.kind === b.kind && (a.name ?? '') === (b.name ?? '');

/** What changed between two versions of a story, as readable values. */
export function storyChanges(before: Story, after: Story, prev: AppData, next: AppData): HistoryChange[] {
  const out: HistoryChange[] = [];
  const projectOf = (d: AppData, s: Story) => d.projects.find((p) => p.id === s.projectId);
  const column = (d: AppData, s: Story) => projectOf(d, s)?.columns.find((c) => c.id === s.columnId)?.name ?? null;
  const labels = (d: AppData, s: Story) => {
    const p = projectOf(d, s);
    const names = s.labelIds.map((id) => p?.labels.find((l) => l.id === id)?.name).filter(Boolean);
    return names.length ? names.join(', ') : null;
  };
  const epic = (d: AppData, s: Story) => (s.epicId ? (d.epics.find((e) => e.id === s.epicId)?.name ?? null) : null);
  const parent = (d: AppData, s: Story) => {
    const ps = s.parentId ? d.stories.find((x) => x.id === s.parentId) : undefined;
    return ps ? storyKey(projectOf(d, ps), ps) : null;
  };
  const files = (s: Story) => (s.attachments?.length ? s.attachments.map((a) => a.name).join(', ') : null);
  const add = (field: HistoryField, from: string | null, to: string | null) => {
    if (from !== to) out.push({ field, from, to });
  };

  if (before.title !== after.title) add('title', before.title, after.title);
  if (before.description.text !== after.description.text || JSON.stringify(before.description.blocks) !== JSON.stringify(after.description.blocks)) {
    // The text itself isn't copied into the history (it can be long); only that it changed.
    if (before.description.text.trim() !== after.description.text.trim()) out.push({ field: 'description' });
  }
  if (before.columnId !== after.columnId) add('column', column(prev, before), column(next, after));
  if (before.type !== after.type) add('type', before.type, after.type);
  if (before.priority !== after.priority) add('priority', before.priority, after.priority);
  if (before.labelIds.join() !== after.labelIds.join()) add('labels', labels(prev, before), labels(next, after));
  if (before.epicId !== after.epicId) add('epic', epic(prev, before), epic(next, after));
  if (before.dueDate !== after.dueDate) add('due', before.dueDate, after.dueDate);
  if (before.parentId !== after.parentId) add('parent', parent(prev, before), parent(next, after));
  if (files(before) !== files(after)) add('attachments', files(before), files(after));
  return out;
}

/**
 * Returns `next` with history entries for every story that changed since `prev`, made by `actor`.
 * Stories that were deleted take their history and comments with them.
 */
export function recordHistory(prev: AppData, next: AppData, actor: Actor, at = Date.now()): AppData {
  if (prev.stories === next.stories) return next;
  const before = new Map(prev.stories.map((s) => [s.id, s]));
  const entries: HistoryEntry[] = [];
  for (const s of next.stories) {
    const b = before.get(s.id);
    if (b === s) continue;
    if (!b) {
      entries.push({ id: uid(), storyId: s.id, projectId: s.projectId, at, actor, action: 'created', changes: [] });
      continue;
    }
    if (!b.archivedAt !== !s.archivedAt) {
      entries.push({ id: uid(), storyId: s.id, projectId: s.projectId, at, actor, action: s.archivedAt ? 'archived' : 'restored', changes: [] });
      continue;
    }
    const changes = storyChanges(b, s, prev, next);
    if (!changes.length) continue; // only its position in the column changed
    const action = changes.every((c) => c.field === 'column') ? 'moved' : 'updated';
    entries.push({ id: uid(), storyId: s.id, projectId: s.projectId, at, actor, action, changes });
  }

  // Deleted stories: drop their history and comments too.
  const alive = next.stories.length < prev.stories.length ? new Set(next.stories.map((s) => s.id)) : null;
  let history = next.history ?? [];
  let comments = next.comments ?? [];
  if (alive) {
    history = history.filter((h) => alive.has(h.storyId));
    comments = comments.filter((c) => alive.has(c.storyId));
  }
  if (!entries.length) return alive ? { ...next, history, comments } : next;

  history = [...history];
  for (const e of entries) {
    if (!foldInto(history, e)) history.push(e);
    trim(history, e.storyId);
  }
  return { ...next, history, comments };
}

/** Folds a title/description edit into the same person's previous text edit of that story, if it was recent. */
function foldInto(history: HistoryEntry[], e: HistoryEntry): boolean {
  if (e.action !== 'updated' || !e.changes.every((c) => TEXT_FIELDS.includes(c.field))) return false;
  for (let i = history.length - 1; i >= 0 && i >= history.length - 50; i--) {
    const h = history[i];
    if (h.storyId !== e.storyId) continue;
    // Only the story's latest entry can take it, so the order of events stays true.
    if (h.action !== 'updated' || !sameActor(h.actor, e.actor) || e.at - (h.updatedAt ?? h.at) > FOLD_MS) return false;
    if (!h.changes.every((c) => TEXT_FIELDS.includes(c.field))) return false;
    const changes = [...h.changes];
    for (const c of e.changes) {
      const j = changes.findIndex((x) => x.field === c.field);
      if (j < 0) changes.push(c);
      else changes[j] = { ...changes[j], to: c.to }; // keep where it started, take where it ended
    }
    // A title edited back to what it was is no change at all.
    const kept = changes.filter((c) => c.field !== 'title' || c.from !== c.to);
    history[i] = { ...h, changes: kept, updatedAt: e.at };
    if (!kept.length) history.splice(i, 1);
    return true;
  }
  return false;
}

function trim(history: HistoryEntry[], storyId: string) {
  let n = 0;
  for (const h of history) if (h.storyId === storyId) n++;
  for (let i = 0; n > HISTORY_LIMIT && i < history.length; ) {
    if (history[i].storyId === storyId) {
      history.splice(i, 1);
      n--;
    } else i++;
  }
}

/** "Claude Code", "You", "Command line"… */
export function actorName(a: Actor | undefined): string {
  if (!a || a.kind === 'user') return a?.name || 'You';
  if (a.name) return a.name;
  return a.kind === 'agent' ? 'AI agent' : a.kind === 'cli' ? 'Command line' : 'Plugin';
}
