import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Check,
  ChevronDown,
  Code,
  Heading1,
  Heading2,
  Heading3,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Pilcrow,
  Quote,
  SquareCode,
  Strikethrough,
  Underline,
  X,
} from 'lucide-react';
import { openContextMenu, type MenuSpec } from './ui/ContextMenu';
import { cx } from '../lib/format';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Editor = any;

const BLOCK_TYPES: { key: string; label: string; icon: React.ReactNode; block: { type: string; props?: Record<string, unknown> } }[] = [
  { key: 'paragraph', label: 'Paragraph', icon: <Pilcrow size={15} />, block: { type: 'paragraph' } },
  { key: 'heading-1', label: 'Heading 1', icon: <Heading1 size={15} />, block: { type: 'heading', props: { level: 1 } } },
  { key: 'heading-2', label: 'Heading 2', icon: <Heading2 size={15} />, block: { type: 'heading', props: { level: 2 } } },
  { key: 'heading-3', label: 'Heading 3', icon: <Heading3 size={15} />, block: { type: 'heading', props: { level: 3 } } },
  { key: 'bulletListItem', label: 'Bullet list', icon: <List size={15} />, block: { type: 'bulletListItem' } },
  { key: 'numberedListItem', label: 'Numbered list', icon: <ListOrdered size={15} />, block: { type: 'numberedListItem' } },
  { key: 'checkListItem', label: 'Checklist', icon: <ListChecks size={15} />, block: { type: 'checkListItem' } },
  { key: 'quote', label: 'Quote', icon: <Quote size={15} />, block: { type: 'quote' } },
  { key: 'codeBlock', label: 'Code block', icon: <SquareCode size={15} />, block: { type: 'codeBlock' } },
];

const COLORS = ['default', 'gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'] as const;
const SWATCH: Record<string, string> = {
  default: 'var(--text)', gray: '#9b9a97', brown: '#64473a', red: '#e03e3e', orange: '#d9730d', yellow: '#dfab01', green: '#4d6461', blue: '#0b6e99', purple: '#6940a5', pink: '#ad1a72',
};

interface ToolbarState {
  block: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  code: boolean;
  textColor: string;
  hasText: boolean;
  link: string | null;
  canNest: boolean;
  canUnnest: boolean;
}

function readState(editor: Editor): ToolbarState {
  const b = editor.getTextCursorPosition().block;
  const s = editor.getActiveStyles();
  return {
    block: b.type === 'heading' ? `heading-${b.props.level}` : b.type,
    bold: !!s.bold,
    italic: !!s.italic,
    underline: !!s.underline,
    strike: !!s.strike,
    code: !!s.code,
    textColor: typeof s.textColor === 'string' ? s.textColor : 'default',
    hasText: !!editor.getSelectedText(),
    link: editor.getSelectedLinkUrl() ?? null,
    canNest: editor.canNestBlock(),
    canUnnest: editor.canUnnestBlock(),
  };
}

/**
 * A fixed formatting toolbar: always the same buttons in the same place (disabled when they don't apply).
 * It re-renders only when what it shows changes, not on every keystroke like BlockNote's toolbar, which
 * made typing and new lines lag.
 */
export function EditorToolbar({ editor }: { editor: Editor }) {
  const [st, setSt] = useState<ToolbarState>(() => readState(editor));
  const last = useRef(JSON.stringify(st));
  const [linking, setLinking] = useState<string | null>(null);

  useEffect(() => {
    const update = () => {
      let next: ToolbarState;
      try {
        next = readState(editor);
      } catch {
        return;
      }
      const key = JSON.stringify(next);
      if (key === last.current) return;
      last.current = key;
      setSt(next);
    };
    const offSel = editor.onSelectionChange(update);
    const offChange = editor.onChange(update);
    return () => {
      offSel?.();
      offChange?.();
    };
  }, [editor]);

  const run = (fn: () => void) => {
    editor.focus();
    fn();
  };
  const toggle = (style: 'bold' | 'italic' | 'underline' | 'strike' | 'code') => run(() => editor.toggleStyles({ [style]: true }));
  const current = BLOCK_TYPES.find((t) => t.key === st.block) ?? BLOCK_TYPES[0];

  const blockMenu = (el: HTMLElement) =>
    openContextMenu(
      el,
      BLOCK_TYPES.map<MenuSpec>((t) => ({
        label: t.label,
        icon: t.icon,
        checked: t.key === st.block,
        onSelect: () =>
          run(() => {
            for (const b of editor.getSelection()?.blocks ?? [editor.getTextCursorPosition().block]) editor.updateBlock(b, t.block);
          }),
      })),
    );

  const colorMenu = (el: HTMLElement) =>
    openContextMenu(
      el,
      COLORS.map<MenuSpec>((c) => ({
        label: c === 'default' ? 'Default' : c[0].toUpperCase() + c.slice(1),
        icon: <span className="tb-swatch" style={{ color: SWATCH[c] }}>A</span>,
        checked: st.textColor === c,
        onSelect: () => run(() => (c === 'default' ? editor.removeStyles({ textColor: st.textColor }) : editor.addStyles({ textColor: c }))),
      })),
    );

  const btn = (label: string, icon: React.ReactNode, on: boolean, onClick: () => void, disabled = false) => (
    <button type="button" className={cx('tb-btn', on && 'on')} title={label} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick}>
      {icon}
    </button>
  );

  if (linking !== null) {
    const apply = () => {
      const url = linking.trim();
      run(() => {
        if (url) editor.createLink(/^[a-z][a-z0-9+.-]*:|^#|^\//i.test(url) ? url : `https://${url}`);
      });
      setLinking(null);
    };
    return (
      <div className="editor-toolbar" onMouseDown={(e) => e.target instanceof HTMLInputElement || e.preventDefault()}>
        <Link2 size={15} className="muted" />
        <input
          autoFocus
          className="tb-link-input"
          placeholder="Paste or type a link…"
          value={linking}
          onChange={(e) => setLinking(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              apply();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setLinking(null);
              editor.focus();
            }
          }}
        />
        {btn('Apply link', <Check size={15} />, false, apply)}
        {btn('Cancel', <X size={15} />, false, () => (setLinking(null), editor.focus()))}
      </div>
    );
  }

  return (
    // Keep the editor's selection: buttons never take focus.
    <div className="editor-toolbar" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" className="tb-select" onClick={(e) => blockMenu(e.currentTarget)} title="Block type">
        {current.icon}
        <span>{current.label}</span>
        <ChevronDown size={13} className="muted" />
      </button>
      <span className="tb-sep" />
      {btn('Bold (⌘B)', <Bold size={15} />, st.bold, () => toggle('bold'))}
      {btn('Italic (⌘I)', <Italic size={15} />, st.italic, () => toggle('italic'))}
      {btn('Underline (⌘U)', <Underline size={15} />, st.underline, () => toggle('underline'))}
      {btn('Strikethrough', <Strikethrough size={15} />, st.strike, () => toggle('strike'))}
      {btn('Inline code', <Code size={15} />, st.code, () => toggle('code'))}
      <button type="button" className={cx('tb-btn', st.textColor !== 'default' && 'on')} title="Text colour" aria-label="Text colour" onClick={(e) => colorMenu(e.currentTarget)}>
        <span className="tb-swatch" style={{ color: SWATCH[st.textColor] ?? 'inherit' }}>A</span>
      </button>
      {btn(st.link ? 'Edit link' : 'Link (select text first)', <Link2 size={15} />, !!st.link, () => setLinking(st.link ?? ''), !st.hasText && !st.link)}
      <span className="tb-sep" />
      {btn('Indent (Tab)', <IndentIncrease size={15} />, false, () => run(() => editor.nestBlock()), !st.canNest)}
      {btn('Outdent (⇧Tab)', <IndentDecrease size={15} />, false, () => run(() => editor.unnestBlock()), !st.canUnnest)}
    </div>
  );
}
