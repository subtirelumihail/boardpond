/**
 * Three-way merge of the data file, used when two writers (the desktop app and the CLI / an AI agent)
 * changed it at the same time. `base` is the version both started from, `local` is ours, `remote` is
 * what is on disk now.
 *
 * Per record (project, story, epic, note, matched by id):
 *  - changed on one side only        → that side wins
 *  - changed on both sides           → the newer `updatedAt` wins (tie: remote)
 *  - created on either side          → kept
 *  - deleted on one side, untouched on the other → deleted; edited on the other → kept
 * Comments and history entries are records too, so both writers' entries are kept.
 * Then story numbers are made unique again and `nextNumber` never goes backwards, so IDs like
 * WEB-12 are never handed out twice.
 */
import type { AppData, HistoryEntry, Project, Story } from './types';

/** History from two writers, back in time order. */
const sortHistory = (h: HistoryEntry[]) => [...h].sort((a, b) => a.at - b.at);

type Rec = { id: string; updatedAt?: number };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function mergeList<T extends Rec>(base: T[], local: T[], remote: T[]): T[] {
  const b = new Map(base.map((x) => [x.id, x]));
  const l = new Map(local.map((x) => [x.id, x]));
  const r = new Map(remote.map((x) => [x.id, x]));
  const pick = (id: string): T | null => {
    const bx = b.get(id);
    const lx = l.get(id);
    const rx = r.get(id);
    if (lx && rx) {
      if (!bx) return (rx.updatedAt ?? 0) > (lx.updatedAt ?? 0) ? rx : lx;
      const lc = !same(lx, bx);
      const rc = !same(rx, bx);
      if (lc && !rc) return lx;
      if (rc && !lc) return rx;
      return (lx.updatedAt ?? 0) > (rx.updatedAt ?? 0) ? lx : rx;
    }
    if (lx) return !bx || !same(lx, bx) ? lx : null; // new locally, or edited locally while deleted remotely
    if (rx) return !bx || !same(rx, bx) ? rx : null;
    return null;
  };
  // Keep local order; records only the other side has go at the end in their order.
  const ids = [...local.map((x) => x.id), ...remote.filter((x) => !l.has(x.id)).map((x) => x.id)];
  return ids.map(pick).filter((x): x is T => !!x);
}

/**
 * `keepNumbers`: whose story numbers win when both sides created a story with the same number.
 * The CLI passes 'local' (it already printed "Created WEB-20"); the app keeps the file's ('remote').
 */
export function mergeData(base: AppData | null, local: AppData, remote: AppData, keepNumbers: 'local' | 'remote' = 'remote'): AppData {
  const B = base ?? { ...remote, projects: [], stories: [], epics: [], notes: [], comments: [], history: [] };
  const projects = mergeList(B.projects, local.projects, remote.projects);
  const stories = mergeList(B.stories, local.stories, remote.stories);
  const winners = new Set((keepNumbers === 'remote' ? remote : local).stories.map((s) => s.id));

  // Numbers only ever grow: take the highest counter either side handed out.
  const maxNext = new Map<string, number>();
  for (const p of [...local.projects, ...remote.projects]) maxNext.set(p.id, Math.max(maxNext.get(p.id) ?? 0, p.nextNumber));

  const fixedProjects: Project[] = projects.map((p) => {
    let next = Math.max(p.nextNumber, maxNext.get(p.id) ?? 0);
    for (const s of stories) if (s.projectId === p.id) next = Math.max(next, s.number + 1);
    return { ...p, nextNumber: next };
  });

  // Two writers may have created different stories with the same number: one keeps it, the other
  // gets a fresh number.
  const byProject = new Map(fixedProjects.map((p) => [p.id, p]));
  const seen = new Map<string, Story>();
  const renumbered = new Map<string, number>();
  const ordered = [...stories].sort((a, b) => Number(winners.has(b.id)) - Number(winners.has(a.id)));
  for (const s of ordered) {
    const k = `${s.projectId}:${s.number}`;
    if (!seen.has(k)) {
      seen.set(k, s);
      continue;
    }
    const p = byProject.get(s.projectId);
    if (!p) continue;
    renumbered.set(s.id, p.nextNumber);
    seen.set(`${s.projectId}:${p.nextNumber}`, s);
    p.nextNumber += 1;
  }

  return {
    // Fields only one side knows about (from a newer version) are kept.
    ...remote,
    ...local,
    projects: fixedProjects,
    stories: renumbered.size ? stories.map((s) => (renumbered.has(s.id) ? { ...s, number: renumbered.get(s.id)! } : s)) : stories,
    epics: mergeList(B.epics, local.epics, remote.epics),
    notes: mergeList(B.notes, local.notes, remote.notes),
    comments: mergeList(B.comments ?? [], local.comments ?? [], remote.comments ?? []),
    history: sortHistory(mergeList(B.history ?? [], local.history ?? [], remote.history ?? [])),
    settings: local.settings,
  };
}
