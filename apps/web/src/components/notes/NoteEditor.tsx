import { useEffect, useRef, useState } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import type { PartialBlock } from '@blocknote/core';
import { FileDown, FileText, MoreHorizontal, Pin, PinOff } from 'lucide-react';
import type { Note, Project } from '@boardpond/core';
import { actions } from '../../store';
import { openContextMenu } from '../ui/ContextMenu';
import { blocksToPlainText, type AnyBlock } from '../../lib/blocks';
import { relativeTime, cx } from '../../lib/format';
import { useResolvedTheme } from '../../theme';
import { fileToDataUrl } from '../RichTextEditor';
import { editorSchema, ReferenceMenu } from '../references';
import { exportNoteMarkdown, exportNotePdf, noteContextMenu } from '../../lib/noteActions';

export function NoteEditor({ note, project }: { note: Note; project: Project }) {
  const theme = useResolvedTheme();
  const [title, setTitle] = useState(note.title);
  const [busy, setBusy] = useState<null | 'pdf' | 'md'>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSave = useRef<(() => void) | null>(null);

  const editor = useCreateBlockNote(
    {
      schema: editorSchema,
      initialContent: note.content.length ? (note.content as PartialBlock[]) : undefined,
      uploadFile: fileToDataUrl,
    },
    [note.id],
  );

  const saveContent = () => {
    const blocks = editor.document;
    actions().updateNote(note.id, { content: blocks, excerpt: blocksToPlainText(blocks as unknown as AnyBlock[], 200) });
  };

  const scheduleSave = () => {
    pendingSave.current = saveContent;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      pendingSave.current = null;
      saveContent();
    }, 350);
  };

  // Flush unsaved edits when switching notes / unmounting (unless the note was deleted).
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (actions().data.notes.some((n) => n.id === note.id)) pendingSave.current?.();
    },
    [note.id],
  );

  const run = async (kind: 'md' | 'pdf') => {
    setBusy(kind);
    if (kind === 'md') await exportNoteMarkdown(title, editor.document);
    else await exportNotePdf(title, editor.document, project, note.updatedAt);
    setBusy(null);
  };

  return (
    <div className="note-editor">
      <div className="note-toolbar">
        <span className="muted small">Edited {relativeTime(note.updatedAt)}</span>
        <span className="spacer" />
        <button
          className={cx('btn ghost sm', note.pinned && 'pinned')}
          onClick={() => actions().setNotePinned(note.id, !note.pinned)}
          title={note.pinned ? 'Unpin note' : 'Pin note to the top'}
        >
          {note.pinned ? <PinOff size={14} /> : <Pin size={14} />} {note.pinned ? 'Unpin' : 'Pin'}
        </button>
        <button className="btn ghost sm" onClick={() => run('md')} disabled={!!busy} title="Export as Markdown">
          <FileText size={14} /> {busy === 'md' ? 'Exporting…' : 'Markdown'}
        </button>
        <button className="btn ghost sm" onClick={() => run('pdf')} disabled={!!busy} title="Export as PDF">
          <FileDown size={14} /> {busy === 'pdf' ? 'Exporting…' : 'PDF'}
        </button>
        <button className="icon-btn" onClick={(e) => openContextMenu(e.currentTarget, noteContextMenu(note, project).slice(1))} aria-label="Note options">
          <MoreHorizontal size={16} />
        </button>
      </div>

      <div className="note-scroll">
        <div className="note-content">
          <input
            className="note-title"
            placeholder="Untitled"
            value={title}
            autoFocus={!note.title}
            onChange={(e) => {
              setTitle(e.target.value);
              actions().updateNote(note.id, { title: e.target.value });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === 'ArrowDown') {
                e.preventDefault();
                editor.focus();
                editor.setTextCursorPosition(editor.document[0], 'start');
              }
            }}
          />
          <BlockNoteView editor={editor} theme={theme} onChange={scheduleSave} className="bn-host">
            <ReferenceMenu editor={editor} selfId={note.id} />
          </BlockNoteView>
        </div>
      </div>
    </div>
  );
}
