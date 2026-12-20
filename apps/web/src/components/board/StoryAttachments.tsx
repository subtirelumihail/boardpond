import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, File, FileArchive, FileAudio, FileCode, FileSpreadsheet, FileText, FileVideo, Paperclip, Plus, Trash2, X } from 'lucide-react';
import type { Attachment, Story } from '@boardpond/core';
import { actions } from '../../store';
import { toast } from '../ui/Toast';
import { getAttachment, MAX_ATTACHMENT_BYTES, putAttachment } from '../../platform/attachments';
import { saveFile, safeFileName } from '../../platform/files';
import { cx } from '../../lib/format';

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const isImage = (a: Attachment) => /^image\/(png|jpe?g|gif|webp|svg\+xml|avif|bmp)$/i.test(a.type);
const ext = (name: string) => (/\.([a-z0-9]{1,6})$/i.exec(name)?.[1] ?? '').toLowerCase();

function FileIcon({ a, size = 22 }: { a: Attachment; size?: number }) {
  const e = ext(a.name);
  if (a.type.startsWith('video/')) return <FileVideo size={size} />;
  if (a.type.startsWith('audio/')) return <FileAudio size={size} />;
  if (['zip', 'gz', 'tgz', 'rar', '7z'].includes(e)) return <FileArchive size={size} />;
  if (['csv', 'xls', 'xlsx', 'numbers'].includes(e)) return <FileSpreadsheet size={size} />;
  if (['js', 'ts', 'tsx', 'json', 'py', 'rs', 'go', 'html', 'css', 'sh', 'yml', 'yaml'].includes(e)) return <FileCode size={size} />;
  if (['pdf', 'txt', 'md', 'doc', 'docx', 'rtf', 'pages'].includes(e)) return <FileText size={size} />;
  return <File size={size} />;
}

/* Object URLs for image previews, shared between renders and panels. */
const urls = new Map<string, Promise<string | null>>();
function useAttachmentUrl(a: Attachment, enabled: boolean) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    if (!urls.has(a.id)) urls.set(a.id, getAttachment(a.id, a.type).then((b) => (b ? URL.createObjectURL(b) : null)));
    void urls.get(a.id)!.then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [a.id, a.type, enabled]);
  return url;
}

/** Store files and attach them to a story. Returns how many were attached. */
export async function attachFiles(storyId: string, files: File[] | FileList): Promise<number> {
  const list = Array.from(files);
  const ok: Attachment[] = [];
  for (const f of list) {
    if (f.size > MAX_ATTACHMENT_BYTES) {
      toast(`“${f.name}” is too big (max ${formatBytes(MAX_ATTACHMENT_BYTES)})`, 'error');
      continue;
    }
    const a: Attachment = { id: uid(), name: f.name || 'pasted-file', type: f.type || '', size: f.size, createdAt: Date.now() };
    try {
      await putAttachment(a.id, f);
      ok.push(a);
    } catch (err) {
      toast(`Couldn't save “${f.name}”: ${String((err as Error)?.message ?? err)}`, 'error');
    }
  }
  if (!ok.length) return 0;
  const story = actions().data.stories.find((s) => s.id === storyId);
  if (!story) return 0;
  actions().updateStory(storyId, { attachments: [...(story.attachments ?? []), ...ok] });
  return ok.length;
}

async function download(a: Attachment) {
  const blob = await getAttachment(a.id, a.type);
  if (!blob) return toast(`“${a.name}” is missing on this computer`, 'error');
  const e = ext(a.name);
  await saveFile({ defaultName: safeFileName(a.name, 'attachment'), data: blob, filter: { name: e ? e.toUpperCase() : 'File', extensions: e ? [e] : ['*'] } });
}

function remove(story: Story, a: Attachment) {
  const before = story.attachments ?? [];
  actions().updateStory(story.id, { attachments: before.filter((x) => x.id !== a.id) });
  // The file itself is only deleted at the next start (if nothing uses it), so Undo can bring it back.
  toast(`Removed “${a.name}”`, 'info', {
    label: 'Undo',
    onClick: () => {
      const cur = actions().data.stories.find((s) => s.id === story.id);
      if (cur && !(cur.attachments ?? []).some((x) => x.id === a.id)) actions().updateStory(story.id, { attachments: [...(cur.attachments ?? []), a] });
    },
  });
}

function Tile({ a, story, onOpen }: { a: Attachment; story: Story; onOpen: () => void }) {
  const [broken, setBroken] = useState(false);
  const img = isImage(a) && !broken; // a file that won't load as an image is shown as a file
  const url = useAttachmentUrl(a, isImage(a));
  return (
    <div className={cx('att-tile', img && 'image')} title={`${a.name} · ${formatBytes(a.size)}`}>
      <button type="button" className="att-preview" onClick={img ? onOpen : () => void download(a)} aria-label={img ? `Preview ${a.name}` : `Download ${a.name}`}>
        {img && url ? <img src={url} alt={a.name} draggable={false} onError={() => setBroken(true)} /> : <FileIcon a={a} />}
        {!img && <span className="att-ext">{ext(a.name) || 'file'}</span>}
      </button>
      <div className="att-info">
        <span className="att-name">{a.name}</span>
        <span className="att-size">{formatBytes(a.size)}</span>
      </div>
      <div className="att-actions">
        <button type="button" className="icon-btn sm" title="Download" aria-label={`Download ${a.name}`} onClick={() => void download(a)}>
          <Download size={13} />
        </button>
        <button type="button" className="icon-btn sm danger" title="Remove" aria-label={`Remove ${a.name}`} onClick={() => remove(story, a)}>
          <Trash2 size={13} />
        </button>
      </div>
    </div>
  );
}

function Lightbox({ items, index, onClose }: { items: Attachment[]; index: number; onClose: () => void }) {
  const [i, setI] = useState(index);
  const a = items[i];
  const url = useAttachmentUrl(a, true);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setI((x) => Math.min(items.length - 1, x + 1));
      else if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
      else return;
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [items.length, onClose]);
  return createPortal(
    <div className="att-lightbox" onClick={onClose} role="dialog" aria-label={a.name}>
      <div className="att-lightbox-bar" onClick={(e) => e.stopPropagation()}>
        <span className="att-lightbox-name">{a.name}</span>
        <span className="muted">{formatBytes(a.size)}{items.length > 1 ? ` · ${i + 1} of ${items.length}` : ''}</span>
        <span className="spacer" />
        <button type="button" className="icon-btn" title="Download" onClick={() => void download(a)}>
          <Download size={16} />
        </button>
        <button type="button" className="icon-btn" title="Close (Esc)" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      {i > 0 && (
        <button type="button" className="att-nav prev" aria-label="Previous" onClick={(e) => (e.stopPropagation(), setI(i - 1))}>
          <ChevronLeft size={22} />
        </button>
      )}
      {url && <img src={url} alt={a.name} onClick={(e) => e.stopPropagation()} />}
      {i < items.length - 1 && (
        <button type="button" className="att-nav next" aria-label="Next" onClick={(e) => (e.stopPropagation(), setI(i + 1))}>
          <ChevronRight size={22} />
        </button>
      )}
    </div>,
    document.body,
  );
}

/** "Attachments" section of the story panel: add (button, drop, paste), preview, download, remove. */
export function StoryAttachments({ story }: { story: Story }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [preview, setPreview] = useState<number | null>(null);
  const list = story.attachments ?? [];
  const images = list.filter(isImage);

  const add = async (files: File[] | FileList | null | undefined) => {
    if (!files || !files.length) return;
    setBusy(true);
    const n = await attachFiles(story.id, files);
    setBusy(false);
    if (n) toast(n === 1 ? 'File attached' : `${n} files attached`);
  };

  // Paste files (e.g. a screenshot) while the panel is open, unless you're typing somewhere.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = e.clipboardData?.files;
      if (!files?.length) return;
      const t = document.activeElement as HTMLElement | null;
      if (t && (t.closest('input, textarea, [contenteditable="true"]') || t.isContentEditable)) return;
      e.preventDefault();
      void add(files);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);

  // Drop files anywhere on the story panel.
  useEffect(() => {
    const panel = document.querySelector('.story-panel');
    if (!panel) return;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const inEditor = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('.bn-editor');
    let depth = 0;
    const enter = (e: Event) => {
      const d = e as DragEvent;
      if (!hasFiles(d) || inEditor(d)) return;
      depth++;
      setOver(true);
    };
    const leave = (e: Event) => {
      if (!hasFiles(e as DragEvent)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: Event) => {
      const d = e as DragEvent;
      if (!hasFiles(d) || inEditor(d)) return;
      d.preventDefault();
      if (d.dataTransfer) d.dataTransfer.dropEffect = 'copy';
    };
    const drop = (e: Event) => {
      const d = e as DragEvent;
      depth = 0;
      setOver(false);
      if (!hasFiles(d) || inEditor(d)) return; // dropped into the description: the editor inlines it there
      d.preventDefault();
      void add(d.dataTransfer?.files);
    };
    panel.addEventListener('dragenter', enter);
    panel.addEventListener('dragleave', leave);
    panel.addEventListener('dragover', overFn);
    panel.addEventListener('drop', drop);
    return () => {
      panel.removeEventListener('dragenter', enter);
      panel.removeEventListener('dragleave', leave);
      panel.removeEventListener('dragover', overFn);
      panel.removeEventListener('drop', drop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.id]);

  return (
    <div className={cx('attachments', over && 'drop-over')}>
      <div className="subtasks-head">
        <div className="section-label">
          Attachments{list.length ? <span className="section-count">{list.length}</span> : null}
        </div>
        <button type="button" className="icon-btn sm" title="Attach files" aria-label="Attach files" onClick={() => input.current?.click()} disabled={busy}>
          <Plus size={15} />
        </button>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        data-testid="attach-input"
        onChange={(e) => {
          void add(e.target.files);
          e.target.value = '';
        }}
      />
      {list.length ? (
        <div className="att-grid">
          {list.map((a) => (
            <Tile key={a.id} a={a} story={story} onOpen={() => setPreview(images.findIndex((x) => x.id === a.id))} />
          ))}
        </div>
      ) : (
        <button
          type="button"
          className="att-empty"
          onClick={() => input.current?.click()}
          onPaste={(e) => {
            if (e.clipboardData.files.length) {
              e.preventDefault();
              void add(e.clipboardData.files);
            }
          }}
          disabled={busy}
        >
          <Paperclip size={14} />
          {busy ? 'Attaching…' : 'Drop files here, paste, or click to attach'}
        </button>
      )}
      {over && <div className="att-drop-hint">Drop to attach to this story</div>}
      {preview !== null && preview >= 0 && <Lightbox items={images} index={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
