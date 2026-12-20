import { Copy, FileDown, FileText, PanelRightOpen, Pin, PinOff, Trash2 } from 'lucide-react';
import type { Note, Project } from '@boardpond/core';
import { actions } from '../store';
import { useUi } from '../ui';
import { confirmDialog } from '../components/ui/Confirm';
import { toast } from '../components/ui/Toast';
import type { MenuSpec } from '../components/ui/ContextMenu';
import { safeFileName, saveFile } from '../platform/files';
import { noteToMarkdown, noteToPdfBlob } from './exportNote';
import type { AnyBlock } from './blocks';

import { blocksToMarkdown } from './markdown';

export async function exportNoteMarkdown(title: string, blocks: unknown[]) {
  try {
    const md = noteToMarkdown(title, blocksToMarkdown(blocks));
    if (await saveFile({ defaultName: `${safeFileName(title, 'note')}.md`, data: md, filter: { name: 'Markdown', extensions: ['md'] } }))
      toast('Exported as Markdown');
  } catch (err) {
    console.error(err);
    toast('Export failed', 'error');
  }
}

export async function exportNotePdf(title: string, blocks: unknown[], project: Project, updatedAt: number) {
  try {
    const meta = `${project.name} · ${new Date(updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}`;
    const blob = await noteToPdfBlob(title, blocks as AnyBlock[], meta);
    if (await saveFile({ defaultName: `${safeFileName(title, 'note')}.pdf`, data: blob, filter: { name: 'PDF', extensions: ['pdf'] } }))
      toast('Exported as PDF');
  } catch (err) {
    console.error(err);
    toast('Export failed', 'error');
  }
}

export async function deleteNoteWithConfirm(note: Note) {
  const ok = await confirmDialog({
    title: 'Delete note?',
    message: `“${note.title || 'Untitled'}” will be permanently deleted.`,
    confirmLabel: 'Delete note',
    danger: true,
  });
  if (!ok) return false;
  actions().deleteNote(note.id);
  if (useUi.getState().openNoteId === note.id) useUi.setState({ openNoteId: null });
  return true;
}

export function noteContextMenu(note: Note, project: Project): MenuSpec[] {
  // Read fresh data: the open editor may have saved since the list rendered.
  const fresh = () => actions().data.notes.find((n) => n.id === note.id) ?? note;
  return [
    { label: 'Open', icon: <PanelRightOpen size={14} />, onSelect: () => useUi.setState({ openNoteId: note.id }) },
    {
      label: note.pinned ? 'Unpin' : 'Pin to top',
      icon: note.pinned ? <PinOff size={14} /> : <Pin size={14} />,
      onSelect: () => actions().setNotePinned(note.id, !note.pinned),
    },
    {
      label: 'Duplicate',
      icon: <Copy size={14} />,
      onSelect: () => {
        const copy = actions().duplicateNote(note.id);
        if (copy) useUi.setState({ openNoteId: copy.id });
      },
    },
    { type: 'separator' },
    { label: 'Export as Markdown', icon: <FileText size={14} />, onSelect: () => { const n = fresh(); void exportNoteMarkdown(n.title, n.content); } },
    { label: 'Export as PDF', icon: <FileDown size={14} />, onSelect: () => { const n = fresh(); void exportNotePdf(n.title, n.content, project, n.updatedAt); } },
    { type: 'separator' },
    { label: 'Delete note', icon: <Trash2 size={14} />, danger: true, onSelect: () => void deleteNoteWithConfirm(note) },
  ];
}
