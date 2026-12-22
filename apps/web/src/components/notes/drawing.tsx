/**
 * Drawing block for notes: a small sketch canvas for quick prototypes and schemas.
 * The shapes are stored as JSON in the block's `data` prop, and rendered as SVG
 * (the same markup is used on screen, in Markdown export and in PDF export).
 */
import { useEffect, useRef, useState } from 'react';
import { createReactBlockSpec } from '@blocknote/react';
import { ArrowUpRight, Circle, Eraser, Minus, PenLine, PenTool, Square, Trash2, Type, Undo2 } from 'lucide-react';
import { cx } from '../../lib/format';
import { confirmDialog } from '../ui/Confirm';

/** Drawing coordinates use a fixed width; the canvas scales to fit the note. */
export const DRAWING_WIDTH = 800;
const MIN_HEIGHT = 160;
const MAX_HEIGHT = 1600;

/** 'ink' follows the theme: dark on light, light on dark. */
const COLORS = ['ink', '#e5484d', '#f76b15', '#30a46c', '#2f80ed', '#8e4ec6'] as const;
const WIDTHS = [2, 4, 8] as const;

type Tool = 'pen' | 'line' | 'arrow' | 'rect' | 'ellipse' | 'text' | 'eraser';
type Pt = [number, number];
export type Shape =
  | { kind: 'pen'; points: Pt[]; color: string; width: number }
  | { kind: 'line' | 'arrow' | 'rect' | 'ellipse'; from: Pt; to: Pt; color: string; width: number }
  | { kind: 'text'; at: Pt; text: string; color: string; size: number };

export function parseDrawing(data: unknown): Shape[] {
  if (typeof data !== 'string' || !data) return [];
  try {
    const v = JSON.parse(data) as { shapes?: Shape[] };
    return Array.isArray(v.shapes) ? v.shapes : [];
  } catch {
    return [];
  }
}

const serialize = (shapes: Shape[]) => JSON.stringify({ v: 1, shapes });
const r = (n: number) => Math.round(n * 10) / 10;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A smooth path through the pen points (quadratic curves through the midpoints). */
function penPath(points: Pt[]): string {
  if (points.length === 1) {
    const [x, y] = points[0];
    return `M${r(x)} ${r(y)} l0.1 0`;
  }
  let d = `M${r(points[0][0])} ${r(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    d += ` Q${r(x)} ${r(y)} ${r((x + nx) / 2)} ${r((y + ny) / 2)}`;
  }
  const last = points[points.length - 1];
  return `${d} L${r(last[0])} ${r(last[1])}`;
}

/** SVG path data of a shape's outline (text has none). */
function shapePath(s: Shape): string {
  switch (s.kind) {
    case 'pen':
      return penPath(s.points);
    case 'line':
      return `M${r(s.from[0])} ${r(s.from[1])} L${r(s.to[0])} ${r(s.to[1])}`;
    case 'arrow': {
      const [x1, y1] = s.from;
      const [x2, y2] = s.to;
      const a = Math.atan2(y2 - y1, x2 - x1);
      const head = 10 + s.width * 2;
      const p = (da: number): string => `${r(x2 - head * Math.cos(a + da))} ${r(y2 - head * Math.sin(a + da))}`;
      return `M${r(x1)} ${r(y1)} L${r(x2)} ${r(y2)} M${p(0.45)} L${r(x2)} ${r(y2)} L${p(-0.45)}`;
    }
    case 'rect': {
      const x = Math.min(s.from[0], s.to[0]);
      const y = Math.min(s.from[1], s.to[1]);
      const w = Math.abs(s.to[0] - s.from[0]);
      const h = Math.abs(s.to[1] - s.from[1]);
      return `M${r(x)} ${r(y)} h${r(w)} v${r(h)} h${r(-w)} Z`;
    }
    case 'ellipse': {
      const cx = (s.from[0] + s.to[0]) / 2;
      const cy = (s.from[1] + s.to[1]) / 2;
      const rx = Math.max(Math.abs(s.to[0] - s.from[0]) / 2, 0.5);
      const ry = Math.max(Math.abs(s.to[1] - s.from[1]) / 2, 0.5);
      return `M${r(cx - rx)} ${r(cy)} a${r(rx)} ${r(ry)} 0 1 0 ${r(rx * 2)} 0 a${r(rx)} ${r(ry)} 0 1 0 ${r(-rx * 2)} 0 Z`;
    }
    default:
      return '';
  }
}

/** Inner SVG markup of all shapes. With `hit`, each shape gets a wide invisible outline for the eraser. */
export function shapesMarkup(shapes: Shape[], ink: string, hit = false): string {
  return shapes
    .map((s, i) => {
      const color = s.color === 'ink' ? ink : s.color;
      if (s.kind === 'text') {
        const lines = s.text.split('\n');
        const tspans = lines.map((l, j) => `<tspan x="${r(s.at[0])}" dy="${j ? s.size * 1.25 : 0}">${esc(l)}</tspan>`).join('');
        return `<text data-i="${i}" x="${r(s.at[0])}" y="${r(s.at[1])}" fill="${color}" font-size="${s.size}" font-family="Helvetica, Arial, sans-serif" dominant-baseline="hanging">${tspans}</text>`;
      }
      const d = shapePath(s);
      const line = `<path d="${d}" fill="none" stroke="${color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
      return hit ? `<g data-i="${i}">${line}<path d="${d}" fill="none" stroke="transparent" stroke-width="${Math.max(16, s.width + 12)}" pointer-events="stroke"/></g>` : line;
    })
    .join('');
}

/** A standalone SVG document of a drawing (for export). */
export function drawingToSvg(data: unknown, height: number, ink = '#1c1c21'): string {
  const h = Math.round(height) || 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DRAWING_WIDTH}" height="${h}" viewBox="0 0 ${DRAWING_WIDTH} ${h}"><rect width="${DRAWING_WIDTH}" height="${h}" fill="#ffffff"/>${shapesMarkup(parseDrawing(data), ink)}</svg>`;
}

export const drawingToDataUrl = (data: unknown, height: number) =>
  `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(drawingToSvg(data, height))))}`;

const TOOLS: { tool: Tool; label: string; icon: React.ReactNode }[] = [
  { tool: 'pen', label: 'Pen', icon: <PenLine size={15} /> },
  { tool: 'line', label: 'Line', icon: <Minus size={15} /> },
  { tool: 'arrow', label: 'Arrow', icon: <ArrowUpRight size={15} /> },
  { tool: 'rect', label: 'Rectangle', icon: <Square size={15} /> },
  { tool: 'ellipse', label: 'Ellipse', icon: <Circle size={15} /> },
  { tool: 'text', label: 'Text', icon: <Type size={15} /> },
  { tool: 'eraser', label: 'Eraser (click or drag over shapes)', icon: <Eraser size={15} /> },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
function DrawingCanvas({ block, editor }: { block: any; editor: any }) {
  const shapes = parseDrawing(block.props.data);
  const height: number = Math.min(Math.max(Number(block.props.height) || 360, MIN_HEIGHT), MAX_HEIGHT);
  const editable: boolean = editor.isEditable;
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<string>('ink');
  const [width, setWidth] = useState<number>(4);
  const [draft, setDraft] = useState<Shape | null>(null);
  const [erased, setErased] = useState<Set<number>>(new Set());
  const [text, setText] = useState<{ at: Pt; value: string } | null>(null);
  const [liveHeight, setLiveHeight] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ start: Pt } | null>(null);

  const save = (next: Shape[], h = height) => editor.updateBlock(block, { props: { data: serialize(next), height: h } });

  const toPoint = (e: React.PointerEvent): Pt => {
    const box = svgRef.current!.getBoundingClientRect();
    const scale = DRAWING_WIDTH / box.width;
    return [(e.clientX - box.left) * scale, (e.clientY - box.top) * scale];
  };

  const eraseAt = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]');
    const i = el && svgRef.current?.contains(el) ? Number(el.getAttribute('data-i')) : NaN;
    if (!Number.isNaN(i) && !erased.has(i)) setErased((s) => new Set(s).add(i));
  };

  const commitText = () => {
    if (text?.value.trim()) save([...shapes, { kind: 'text', at: text.at, text: text.value.trimEnd(), color, size: 12 + width * 2 }]);
    setText(null);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!editable || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const p = toPoint(e);
    if (tool === 'text') {
      if (text) commitText();
      setText({ at: p, value: '' });
      return;
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { start: p };
    if (tool === 'eraser') eraseAt(e);
    else if (tool === 'pen') setDraft({ kind: 'pen', points: [p], color, width });
    else setDraft({ kind: tool, from: p, to: p, color, width });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    if (tool === 'eraser') return eraseAt(e);
    const p = toPoint(e);
    setDraft((d) => {
      if (!d) return d;
      if (d.kind === 'pen') {
        const last = d.points[d.points.length - 1];
        return Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5 ? d : { ...d, points: [...d.points, p] };
      }
      if (d.kind === 'text') return d;
      // Shift keeps lines straight (45°) and boxes square.
      let to = p;
      if (e.shiftKey) {
        const dx = p[0] - d.from[0];
        const dy = p[1] - d.from[1];
        if (d.kind === 'rect' || d.kind === 'ellipse') {
          const m = Math.max(Math.abs(dx), Math.abs(dy));
          to = [d.from[0] + Math.sign(dx || 1) * m, d.from[1] + Math.sign(dy || 1) * m];
        } else {
          const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          const len = Math.hypot(dx, dy);
          to = [d.from[0] + len * Math.cos(a), d.from[1] + len * Math.sin(a)];
        }
      }
      return { ...d, to };
    });
  };

  const onPointerUp = () => {
    if (!drag.current) return;
    drag.current = null;
    if (tool === 'eraser') {
      if (erased.size) save(shapes.filter((_, i) => !erased.has(i)));
      setErased(new Set());
      return;
    }
    if (draft) {
      const tiny = draft.kind !== 'pen' && draft.kind !== 'text' && Math.hypot(draft.to[0] - draft.from[0], draft.to[1] - draft.from[1]) < 3;
      if (!tiny) save([...shapes, draft]);
    }
    setDraft(null);
  };

  // Drag the bottom edge to make the canvas taller or shorter.
  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const y0 = e.clientY;
    const scale = DRAWING_WIDTH / svgRef.current!.getBoundingClientRect().width;
    let h = height;
    const move = (ev: PointerEvent) => {
      h = Math.round(Math.min(Math.max(height + (ev.clientY - y0) * scale, MIN_HEIGHT), MAX_HEIGHT));
      setLiveHeight(h);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setLiveHeight(null);
      if (h !== height) save(shapes, h);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const clear = async () => {
    if (await confirmDialog({ title: 'Clear drawing?', message: 'Everything in this drawing will be removed.', confirmLabel: 'Clear', danger: true })) save([]);
  };

  const h = liveHeight ?? height;
  const visible = erased.size ? shapes.filter((_, i) => !erased.has(i)) : shapes;
  // Keep indices stable while erasing (hit targets use the original index).
  const markup = erased.size ? shapesMarkup(shapes, 'currentColor', true).replace(/<(g|text) data-i="(\d+)"/g, (m, tag, i) => (erased.has(Number(i)) ? `<${tag} data-i="${i}" opacity="0.15"` : m)) : shapesMarkup(visible, 'currentColor', tool === 'eraser');

  return (
    <div className={cx('drawing', editable && 'editable')} contentEditable={false} onMouseDown={(e) => editable && e.stopPropagation()}>
      {editable && (
        <div className="drawing-toolbar">
          {TOOLS.map((t) => (
            <button key={t.tool} className={cx('drawing-btn', tool === t.tool && 'active')} title={t.label} aria-label={t.label} onClick={() => setTool(t.tool)}>
              {t.icon}
            </button>
          ))}
          <span className="drawing-sep" />
          {COLORS.map((c) => (
            <button key={c} className={cx('drawing-color', color === c && 'active')} style={{ background: c === 'ink' ? 'var(--text)' : c }} aria-label={c === 'ink' ? 'Default color' : c} onClick={() => setColor(c)} />
          ))}
          <span className="drawing-sep" />
          {WIDTHS.map((w) => (
            <button key={w} className={cx('drawing-btn', width === w && 'active')} title={`Thickness ${w}`} aria-label={`Thickness ${w}`} onClick={() => setWidth(w)}>
              <span className="drawing-width" style={{ height: w, width: 14 }} />
            </button>
          ))}
          <span className="spacer" />
          <button className="drawing-btn" title="Undo last shape" aria-label="Undo last shape" disabled={!shapes.length} onClick={() => save(shapes.slice(0, -1))}>
            <Undo2 size={15} />
          </button>
          <button className="drawing-btn" title="Clear drawing" aria-label="Clear drawing" disabled={!shapes.length} onClick={() => void clear()}>
            <Trash2 size={15} />
          </button>
        </div>
      )}
      <div className="drawing-stage">
        <svg
          ref={svgRef}
          className={cx('drawing-svg', `tool-${tool}`)}
          viewBox={`0 0 ${DRAWING_WIDTH} ${h}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <g dangerouslySetInnerHTML={{ __html: markup }} />
          {draft && <g dangerouslySetInnerHTML={{ __html: shapesMarkup([draft], 'currentColor') }} />}
        </svg>
        {text && (
          <TextInput
            at={text.at}
            svg={svgRef.current}
            color={color === 'ink' ? 'var(--text)' : color}
            size={12 + width * 2}
            value={text.value}
            onChange={(value) => setText((t) => (t ? { ...t, value } : t))}
            onDone={commitText}
            onCancel={() => setText(null)}
          />
        )}
        {!shapes.length && !draft && !text && <div className="drawing-empty">{editable ? 'Draw here' : 'Empty drawing'}</div>}
      </div>
      {editable && <div className="drawing-resize" onPointerDown={startResize} title="Drag to resize" />}
    </div>
  );
}

function TextInput(props: { at: Pt; svg: SVGSVGElement | null; color: string; size: number; value: string; onChange: (v: string) => void; onDone: () => void; onCancel: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const scale = props.svg ? props.svg.getBoundingClientRect().width / DRAWING_WIDTH : 1;
  return (
    <textarea
      ref={ref}
      className="drawing-text-input"
      style={{ left: props.at[0] * scale, top: props.at[1] * scale, color: props.color, fontSize: props.size * scale }}
      value={props.value}
      rows={Math.max(1, props.value.split('\n').length)}
      placeholder="Type, then Enter"
      onChange={(e) => props.onChange(e.target.value)}
      onBlur={props.onDone}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          props.onDone();
        } else if (e.key === 'Escape') props.onCancel();
      }}
    />
  );
}

export const DrawingBlock = createReactBlockSpec(
  {
    type: 'drawing',
    propSchema: {
      data: { default: '' },
      height: { default: 360 },
    },
    content: 'none',
  },
  {
    render: ({ block, editor }) => <DrawingCanvas block={block} editor={editor} />,
    // HTML export / copy: the drawing as an image.
    toExternalHTML: ({ block }) => <img src={drawingToDataUrl(block.props.data, block.props.height)} alt="Drawing" />,
  },
);

/** Slash menu entry ("/drawing"). */
export function drawingSlashItem(editor: any) {
  return {
    title: 'Drawing',
    subtext: 'Sketch a prototype or a diagram',
    aliases: ['draw', 'sketch', 'diagram', 'whiteboard', 'canvas', 'schema'],
    group: 'Media',
    icon: <PenTool size={18} />,
    onItemClick: () => {
      const cur = editor.getTextCursorPosition().block;
      const isEmpty = Array.isArray(cur.content) && cur.content.length === 0 && cur.type === 'paragraph';
      const block = { type: 'drawing', props: { data: '', height: 360 } };
      if (isEmpty) editor.replaceBlocks([cur], [block]);
      else editor.insertBlocks([block], cur, 'after');
    },
  };
}
