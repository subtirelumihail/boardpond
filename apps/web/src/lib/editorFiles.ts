import type { BlockNoteEditor, PartialBlock } from '@blocknote/core';
import { toast } from '../components/ui/Toast';

/**
 * Pasting: BlockNote reads the plain-text copy as Markdown whenever it *looks* like Markdown (a numbered
 * list, `*word*`…), even when the clipboard also has the formatted (HTML) copy, so pasting from a web
 * page or a document lost bold, links and so on. Prefer the formatted copy; plain text from code
 * editors and the like (no HTML) is still read as Markdown.
 */
export const pasteHandler = ({ defaultPasteHandler }: { defaultPasteHandler: (o?: { prioritizeMarkdownOverHTML?: boolean; plainTextAsMarkdown?: boolean }) => boolean | undefined }) =>
  defaultPasteHandler({ prioritizeMarkdownOverHTML: false, plainTextAsMarkdown: true });

export const hasFiles = (dt: DataTransfer | null | undefined) => !!dt && Array.from(dt.types).includes('Files');

/** Files are kept inside the note / description, so keep them a reasonable size. */
const MAX_INLINE_BYTES = 20 * 1024 * 1024;

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function blockType(file: File): 'image' | 'video' | 'audio' | 'file' {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  return 'file';
}

/** The block under a point on screen, if it's inside this editor. */
function blockAt(editor: BlockNoteEditor<any, any, any>, x: number, y: number) {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-node-type="blockContainer"][data-id]');
  if (!el || !editor.domElement?.contains(el)) return undefined;
  return editor.getBlock(el.dataset.id!);
}

/**
 * Put dropped files into the editor where they were dropped: images, videos and audio show inline,
 * anything else (PDF, zip…) becomes a file block.
 */
export async function insertFiles(editor: BlockNoteEditor<any, any, any>, files: File[], at?: { x: number; y: number }) {
  const ok = files.filter((f) => f.size <= MAX_INLINE_BYTES);
  if (ok.length < files.length) toast(`Files over ${MAX_INLINE_BYTES / 1024 / 1024} MB can't go in the text. Attach them to a story instead.`, 'error');
  if (!ok.length) return;
  const blocks: PartialBlock<any, any, any>[] = [];
  for (const f of ok) {
    try {
      blocks.push({ type: blockType(f), props: { url: await fileToDataUrl(f), name: f.name } } as PartialBlock<any, any, any>);
    } catch {
      toast(`Couldn't read ${f.name}`, 'error');
    }
  }
  if (!blocks.length) return;
  const doc = editor.document;
  let target = (at && blockAt(editor, at.x, at.y)) ?? (at ? undefined : editor.getTextCursorPosition().block) ?? doc[doc.length - 1];
  const isEmptyParagraph = target.type === 'paragraph' && !(target.content as unknown[] | undefined)?.length;
  if (isEmptyParagraph) editor.replaceBlocks([target], blocks);
  else editor.insertBlocks(blocks, target, 'after');
  // Leave a paragraph after the last file so you can keep typing.
  const last = editor.document[editor.document.length - 1];
  if (last.type !== 'paragraph') editor.insertBlocks([{ type: 'paragraph' }], last, 'after');
}

const handledDrops = new WeakSet<DataTransfer>();

/** Props for the element around an editor: dropped files go into the editor instead of anywhere else. */
export function fileDropProps(editor: BlockNoteEditor<any, any, any>, enabled = true) {
  return {
    onDragOverCapture: (e: React.DragEvent) => {
      if (!enabled || !hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    onDropCapture: (e: React.DragEvent) => {
      if (!enabled || !hasFiles(e.dataTransfer)) return;
      // Handle it ourselves: BlockNote only takes files when the drag carries nothing else (browsers and
      // many apps add text or a link), and otherwise the drop did nothing.
      e.preventDefault();
      e.stopPropagation();
      // BlockNote re-sends a drop to the editor with the same files: insert them once.
      if (handledDrops.has(e.dataTransfer)) return;
      handledDrops.add(e.dataTransfer);
      void insertFiles(editor, Array.from(e.dataTransfer.files), { x: e.clientX, y: e.clientY });
    },
  };
}

/**
 * A file dropped where nothing takes it must not open in the window (that replaced the whole app with the
 * PDF or image). Places that take files (editors, the story panel) handle the drop before this.
 */
export function guardFileDrops() {
  const over = (e: DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    if (!e.defaultPrevented && e.dataTransfer) e.dataTransfer.dropEffect = 'none';
    e.preventDefault();
  };
  const drop = (e: DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    const handled = e.defaultPrevented;
    e.preventDefault();
    if (!handled) toast('Drop files into a note, a description or an open story.');
  };
  window.addEventListener('dragover', over);
  window.addEventListener('drop', drop);
  return () => {
    window.removeEventListener('dragover', over);
    window.removeEventListener('drop', drop);
  };
}
