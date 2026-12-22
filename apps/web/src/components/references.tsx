/*
 * References: a story, epic or note mentioned inside any description or note.
 *
 * Stored as BlockNote inline content `{ type: 'reference', props: { kind, refId, label } }`. `refId` is the
 * item's id, so a reference survives renames and moves; `label` is the text it had when inserted (shown if the
 * item is gone, and used for exports when the item can't be found).
 *
 * In Markdown (what the CLI, AI agents and GitHub see) a reference is a link with a `#pb:` address:
 *   [WEB-12](#pb:story/<id or WEB-12>)   [Payments](#pb:epic/<id or name>)   [Ideas](#pb:note/<id or title>)
 * so it reads as plain text on GitHub, and turns back into a reference when parsed.
 */
import { BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs } from '@blocknote/core';
import { createReactInlineContentSpec, SuggestionMenuController, type DefaultReactSuggestionItem } from '@blocknote/react';
import { FileText, Flag, SquareCheck } from 'lucide-react';
import type { AppData, Epic, Note, Story } from '@boardpond/core';
import { actions, useApp } from '../store';
import { openStoryInProject, setView, useUi } from '../ui';
import { cx } from '../lib/format';
import { setReferenceResolver } from '../lib/blocks';
import { DrawingBlock } from './notes/drawing';

export type RefKind = 'story' | 'epic' | 'note';

/* --------------------------------- lookup ---------------------------------- */

const storyKey = (d: AppData, s: Story) => `${d.projects.find((p) => p.id === s.projectId)?.key ?? '?'}-${s.number}`;

/** Find what a reference points to, by id, or (for references written by hand / agents) by key, name or title. */
export function findRef(d: AppData, kind: RefKind, ref: string): Story | Epic | Note | undefined {
  const want = ref.trim();
  const lower = want.toLowerCase();
  if (kind === 'story') return d.stories.find((s) => s.id === want) ?? d.stories.find((s) => storyKey(d, s).toLowerCase() === lower);
  // Names can repeat across projects: prefer the open project's.
  const here = <T extends { projectId: string }>(xs: T[]) => xs.find((x) => x.projectId === d.settings.activeProjectId) ?? xs[0];
  if (kind === 'epic') return d.epics.find((e) => e.id === want) ?? here(d.epics.filter((e) => e.name.toLowerCase() === lower));
  return d.notes.find((n) => n.id === want) ?? here(d.notes.filter((n) => n.title.trim().toLowerCase() === lower));
}

/** The text a reference reads as (story key, epic name, note title). */
export function refText(d: AppData, kind: RefKind, refId: string, fallback: string): string {
  const it = findRef(d, kind, refId);
  if (!it) return fallback || 'missing';
  if (kind === 'story') return storyKey(d, it as Story);
  if (kind === 'epic') return (it as Epic).name;
  return (it as Note).title.trim() || 'Untitled note';
}

/** Open what a reference points to. */
export function openReference(kind: RefKind, refId: string) {
  const d = actions().data;
  const it = findRef(d, kind, refId);
  if (!it) return;
  const projectId = (it as { projectId: string }).projectId;
  if (kind === 'story') {
    const ui = useUi.getState();
    if (ui.view === 'board' && d.settings.activeProjectId === projectId) useUi.setState({ openStoryId: it.id, selectedStoryIds: [] });
    else openStoryInProject(projectId, it.id);
    return;
  }
  if (d.settings.activeProjectId !== projectId) actions().setActiveProject(projectId);
  if (kind === 'epic') {
    useUi.setState({ openEpicId: it.id, openNoteId: null });
    setView('epics');
  } else {
    useUi.setState({ openNoteId: it.id, openEpicId: null });
    setView('notes');
  }
}

/* ---------------------------------- chip ----------------------------------- */

/**
 * The editor (ProseMirror) listens for mousedown on its own element, before React sees the event, and would
 * select and redraw the chip, so the click never arrives. Stop it natively, on the chip itself.
 */
function stopEditorMouseDown(el: HTMLElement | null) {
  if (!el || (el as { _refBound?: boolean })._refBound) return;
  (el as { _refBound?: boolean })._refBound = true;
  el.addEventListener('mousedown', (e) => {
    e.stopPropagation();
    e.preventDefault();
  });
}

function RefChip({ kind, refId, label }: { kind: RefKind; refId: string; label: string }) {
  // Select stable objects (not a fresh one per render) and derive the rest.
  const item = useApp((s) => findRef(s.data, kind, refId));
  const project = useApp((s) => (item ? s.data.projects.find((p) => p.id === (item as { projectId: string }).projectId) : undefined));
  let text = label || 'missing';
  let title = '';
  let done = false;
  let icon = kind === 'story' ? <SquareCheck size={12} /> : kind === 'epic' ? <Flag size={12} /> : <FileText size={12} />;
  if (item && kind === 'story') {
    const s = item as Story;
    const col = project?.columns.find((c) => c.id === s.columnId);
    text = `${project?.key ?? '?'}-${s.number}`;
    title = s.title;
    done = col?.kind === 'done' || !!s.archivedAt;
  } else if (item && kind === 'epic') {
    const e = item as Epic;
    text = e.name;
    icon = <span className="ref-dot" style={{ background: e.color }} />;
  } else if (item) {
    text = (item as Note).title.trim() || 'Untitled note';
  }
  return (
    <span
      className={cx('ref-chip', `ref-${kind}`, !item && 'missing', done && 'done')}
      title={item ? `${text}${title ? ` · ${title}` : ''}${project && project.id !== actions().data.settings.activeProjectId ? ` (${project.name})` : ''} — click to open` : `${label} (deleted)`}
      ref={stopEditorMouseDown}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openReference(kind, refId);
      }}
      data-ref-kind={kind}
      data-ref-id={refId}
    >
      {icon}
      <span className="ref-text">{text}</span>
      {title && <span className="ref-title">{title}</span>}
    </span>
  );
}

export const Reference = createReactInlineContentSpec(
  {
    type: 'reference',
    propSchema: {
      kind: { default: 'story' },
      refId: { default: '' },
      label: { default: '' },
    },
    content: 'none',
  },
  {
    render: ({ inlineContent }) => {
      const p = inlineContent.props as { kind: RefKind; refId: string; label: string };
      return <RefChip kind={p.kind} refId={p.refId} label={p.label} />;
    },
  },
);

/** The editor schema used everywhere (descriptions and notes): the defaults plus references. */
export const editorSchema = BlockNoteSchema.create({
  inlineContentSpecs: { ...defaultInlineContentSpecs, reference: Reference },
});

/** Notes also have drawings. */
export const noteSchema = BlockNoteSchema.create({
  blockSpecs: { ...defaultBlockSpecs, drawing: DrawingBlock() },
  inlineContentSpecs: { ...defaultInlineContentSpecs, reference: Reference },
});

/* --------------------------------- picker ---------------------------------- */

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyEditor = any;

function matches(q: string, ...fields: string[]) {
  if (!q) return true;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = fields.join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Items for the `@` menu: stories, epics and notes (current project first). */
export function referenceItems(editor: AnyEditor, query: string, selfId?: string): DefaultReactSuggestionItem[] {
  const d = actions().data;
  const active = d.settings.activeProjectId;
  const projectRank = (pid: string) => (pid === active ? 0 : 1);
  const insert = (kind: RefKind, id: string, label: string) => () => {
    editor.insertInlineContent([{ type: 'reference', props: { kind, refId: id, label } }, ' ']);
  };
  const q = query.trim();
  const keyOf = (pid: string) => d.projects.find((p) => p.id === pid)?.key ?? '';
  const nameOf = (pid: string) => d.projects.find((p) => p.id === pid)?.name ?? '';
  const other = (pid: string) => (pid === active ? '' : ` · ${nameOf(pid)}`);

  const stories = d.stories
    .filter((s) => s.id !== selfId && !s.archivedAt && matches(q, `${keyOf(s.projectId)}-${s.number}`, s.title))
    .sort((a, b) => projectRank(a.projectId) - projectRank(b.projectId) || b.updatedAt - a.updatedAt)
    .slice(0, 8)
    .map<DefaultReactSuggestionItem>((s) => ({
      title: `${keyOf(s.projectId)}-${s.number} ${s.title}`,
      subtext: `Story${other(s.projectId)}`,
      group: 'Stories',
      icon: <SquareCheck size={16} />,
      onItemClick: insert('story', s.id, `${keyOf(s.projectId)}-${s.number}`),
    }));
  const epics = d.epics
    .filter((e) => e.id !== selfId && matches(q, e.name))
    .sort((a, b) => projectRank(a.projectId) - projectRank(b.projectId))
    .slice(0, 5)
    .map<DefaultReactSuggestionItem>((e) => ({
      title: e.name,
      subtext: `Epic${other(e.projectId)}`,
      group: 'Epics',
      icon: <span className="ref-dot lg" style={{ background: e.color }} />,
      onItemClick: insert('epic', e.id, e.name),
    }));
  const notes = d.notes
    .filter((n) => n.id !== selfId && matches(q, n.title || 'Untitled note'))
    .sort((a, b) => projectRank(a.projectId) - projectRank(b.projectId) || b.updatedAt - a.updatedAt)
    .slice(0, 5)
    .map<DefaultReactSuggestionItem>((n) => ({
      title: n.title.trim() || 'Untitled note',
      subtext: `Note${other(n.projectId)}`,
      group: 'Notes',
      icon: <FileText size={16} />,
      onItemClick: insert('note', n.id, n.title.trim() || 'Untitled note'),
    }));
  return [...stories, ...epics, ...notes];
}

/** Put inside a <BlockNoteView>: typing `@` opens the reference picker. */
export function ReferenceMenu({ editor, selfId }: { editor: AnyEditor; selfId?: string }) {
  return <SuggestionMenuController triggerCharacter="@" getItems={async (query) => referenceItems(editor, query, selfId)} />;
}

/* ------------------------------- Markdown ---------------------------------- */

// A fragment address: BlockNote's Markdown reader/writer drop custom schemes (pb:…), but keep `#…` links,
// and on GitHub it is a harmless in-page link.
const HREF = /^#pb:(story|epic|note)\/(.+)$/;
export const refHref = (kind: RefKind, id: string) => `#pb:${kind}/${encodeURIComponent(id)}`;

type Json = Record<string, any>;
const mapInline = (blocks: unknown[], fn: (c: Json) => Json | Json[]): unknown[] =>
  (blocks as Json[]).map((b) => {
    const out: Json = { ...b };
    if (Array.isArray(b.content)) out.content = b.content.flatMap((c: Json) => fn(c));
    else if (b.content && b.content.type === 'tableContent')
      out.content = {
        ...b.content,
        rows: b.content.rows.map((r: Json) => ({
          ...r,
          cells: r.cells.map((cell: any) =>
            Array.isArray(cell) ? cell.flatMap((c: Json) => fn(c)) : cell && Array.isArray(cell.content) ? { ...cell, content: cell.content.flatMap((c: Json) => fn(c)) } : cell,
          ),
        })),
      };
    if (Array.isArray(b.children)) out.children = mapInline(b.children, fn);
    return out;
  });

/**
 * References → `[text](#pb:kind/name)` links, so the standard Markdown exporter can write them. The address is
 * the story key / epic name / note title, not the id: ids are different on each teammate's computer (GitHub
 * Sync), while keys and names are shared. Reading it back turns it into an id-based reference again.
 */
export function referencesToLinks(blocks: unknown[], d: AppData = actions().data): unknown[] {
  return mapInline(blocks, (c) => {
    if (c.type !== 'reference') return c;
    const { kind, refId, label } = c.props as { kind: RefKind; refId: string; label: string };
    const text = refText(d, kind, refId, label);
    const found = !!findRef(d, kind, refId);
    return { type: 'link', href: refHref(kind, found ? text : label || refId), content: [{ type: 'text', text, styles: {} }] };
  });
}

/** `#pb:` links (from Markdown) → references. A story / epic / note given by key, name or title gets its id. */
export function linksToReferences(blocks: unknown[], d: AppData = actions().data): unknown[] {
  return mapInline(blocks, (c) => {
    if (c.type !== 'link') return c;
    const m = HREF.exec(String(c.href ?? ''));
    if (!m) return c;
    const kind = m[1] as RefKind;
    let ref = m[2];
    try {
      ref = decodeURIComponent(ref);
    } catch {
      /* keep as is */
    }
    const label = (c.content ?? []).map((t: Json) => t.text ?? '').join('');
    const it = findRef(d, kind, ref);
    return { type: 'reference', props: { kind, refId: it?.id ?? ref, label: label || ref } };
  });
}

/** Plain-text form of a reference (search, excerpts). */
export function referenceText(c: { props?: Record<string, unknown> }): string {
  const p = (c.props ?? {}) as { kind: RefKind; refId: string; label: string };
  try {
    return refText(actions().data, p.kind, p.refId, p.label);
  } catch {
    return p.label ?? '';
  }
}

setReferenceResolver(referenceText);
