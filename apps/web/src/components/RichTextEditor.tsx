import { useEffect, useMemo, useRef, useState } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import type { PartialBlock } from '@blocknote/core';
import type { RichText } from '@boardpond/core';
import { blocksToPlainText, type AnyBlock } from '../lib/blocks';
import { blocksToMarkdown, markdownToBlocks } from '../lib/markdown';
import { useResolvedTheme } from '../theme';
import { cx } from '../lib/format';
import { editorSchema, ReferenceMenu } from './references';
import { EditorToolbar } from './EditorToolbar';

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Text-only descriptions (older data, or Markdown written by the CLI) are parsed into rich blocks. */
function initialBlocks(value: RichText): PartialBlock[] | undefined {
  if (value.blocks.length) return value.blocks as PartialBlock[];
  if (!value.text.trim()) return undefined;
  return markdownToBlocks(value.text);
}

interface Props {
  /** Changing this re-creates the editor (e.g. story / epic id). */
  docKey: string;
  value: RichText;
  onChange: (value: RichText) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  /** Report every change right away instead of debouncing (for forms submitted immediately). */
  immediate?: boolean;
  /**
   * Keep edits as a draft and show Save / Cancel buttons instead of saving as you type.
   * ⌘/Ctrl+Enter saves. A draft left open when the editor unmounts is saved, so nothing is lost.
   */
  confirm?: boolean;
  /** The story / epic this describes (left out of the @ picker). */
  selfId?: string;
}

/**
 * Jira-style description editor: renders as rich text, and shows a fixed
 * formatting toolbar while you edit. Slash menu, markdown shortcuts and
 * drag handles from BlockNote are all available.
 */
export function RichTextEditor({ docKey, value, onChange, placeholder = 'Add a description…', className, autoFocus, immediate, confirm, selfId }: Props) {
  const theme = useResolvedTheme();
  const wrap = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const valueRef = useRef(value);
  valueRef.current = value;
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  /** Serialized document as last saved; the draft is dirty when it differs. */
  const baseline = useRef<string | null>(null);

  const editor = useCreateBlockNote(
    {
      schema: editorSchema,
      initialContent: initialBlocks(value),
      uploadFile: fileToDataUrl,
      placeholders: { emptyDocument: placeholder, default: "Type '/' for commands, '@' to link a story, epic or note" },
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docKey],
  );

  const emit = useMemo(
    () => () => {
      const blocks = editor.document as unknown as AnyBlock[];
      const isEmpty = blocks.length === 1 && blocks[0].type === 'paragraph' && !(blocks[0].content as unknown[] | undefined)?.length;
      // `text` is Markdown so the CLI / AI agents see the same formatting.
      let text: string;
      try {
        text = isEmpty ? '' : blocksToMarkdown(blocks as unknown[]).trim();
      } catch {
        text = blocksToPlainText(blocks, 2000);
      }
      onChangeRef.current({ blocks: isEmpty ? [] : (blocks as unknown[]), text });
    },
    [editor],
  );

  const snapshot = () => JSON.stringify(editor.document);

  const schedule = () => {
    if (confirm) {
      // Any edit makes it dirty right away (cheap). Whether it's back to the saved text is checked once
      // typing pauses: serialising the whole document on every keystroke made typing lag.
      if (baseline.current === null) baseline.current = snapshot();
      setDirty(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        if (baseline.current !== null && snapshot() === baseline.current) setDirty(false);
      }, 400);
      return;
    }
    if (immediate) return emit();
    pending.current = emit;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      pending.current = null;
      emit();
    }, 350);
  };

  const save = () => {
    emit();
    baseline.current = snapshot();
    setDirty(false);
    setActive(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const cancel = () => {
    const blocks = initialBlocks(valueRef.current) ?? [{ type: 'paragraph' }];
    editor.replaceBlocks(editor.document, blocks as PartialBlock[]);
    baseline.current = snapshot();
    setDirty(false);
    setActive(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  // Baseline for the draft comparison, taken once the editor has its initial content.
  useEffect(() => {
    if (confirm) baseline.current = snapshot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, confirm]);

  // Flush on unmount / doc switch (an unsaved draft is saved rather than lost).
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      pending.current?.();
      if (confirm && dirtyRef.current) emit();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [docKey],
  );

  useEffect(() => {
    if (autoFocus) setTimeout(() => editor.focus(), 50);
  }, [editor, autoFocus]);

  // Leave "edit mode" when clicking anywhere outside the editor and its menus.
  useEffect(() => {
    if (!active) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (wrap.current?.contains(t)) return;
      if (t.closest('.bn-container, .mantine-Popover-dropdown, .mantine-Menu-dropdown, [data-floating-ui-portal], .ctx-menu')) return;
      setActive(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [active]);

  return (
    <div
      ref={wrap}
      className={cx('rich', active && 'active', confirm && dirty && 'dirty', className)}
      onFocus={() => setActive(true)}
      onMouseDown={() => setActive(true)}
      onKeyDown={(e) => {
        if (confirm && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          save();
        }
      }}
    >
      {/* No BlockNote toolbar / drag handle: they re-render on every keystroke (typing lag). Ours is fixed. */}
      <BlockNoteView editor={editor} theme={theme} onChange={schedule} formattingToolbar={false} sideMenu={false} className="bn-host rich-host">
        <ReferenceMenu editor={editor} selfId={selfId} />
        {active && (
          <div className="rich-toolbar">
            <EditorToolbar editor={editor} />
          </div>
        )}
      </BlockNoteView>
      {confirm && (active || dirty) && (
        <div className="rich-actions" onMouseDown={(e) => e.preventDefault()}>
          <button type="button" className="btn primary sm" onClick={save} disabled={!dirty} title="Save (⌘/Ctrl+Enter)">
            Save
          </button>
          <button type="button" className="btn ghost sm" onClick={cancel}>
            Cancel
          </button>
          {dirty && <span className="muted small rich-unsaved">Unsaved changes</span>}
        </div>
      )}
    </div>
  );
}
