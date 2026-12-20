/* Helpers working on BlockNote's JSON block shape without importing the editor. */

export interface InlineText {
  type: 'text';
  text: string;
  styles?: Record<string, string | boolean>;
}
export interface InlineLink {
  type: 'link';
  href: string;
  content: InlineText[];
}
export type Inline = InlineText | InlineLink | { type: string; [k: string]: unknown };

export interface AnyBlock {
  id?: string;
  type: string;
  props?: Record<string, unknown>;
  content?: Inline[] | { type: 'tableContent'; rows: { cells: unknown[] }[] } | string;
  children?: AnyBlock[];
}

/** How a reference (story / epic / note mention) reads as text; set by components/references. */
let referenceResolver: (c: { props?: Record<string, unknown> }) => string = (c) => String(c.props?.label ?? '');
export function setReferenceResolver(fn: typeof referenceResolver) {
  referenceResolver = fn;
}
export const referenceToText = (c: unknown) => referenceResolver(c as { props?: Record<string, unknown> });

export function inlineToText(content: unknown): string {
  if (!Array.isArray(content)) return typeof content === 'string' ? content : '';
  return content
    .map((c: Inline) => {
      if (c.type === 'text') return (c as InlineText).text;
      if (c.type === 'link') return (c as InlineLink).content.map((t) => t.text).join('');
      if (c.type === 'reference') return referenceToText(c);
      return '';
    })
    .join('');
}

export function cellContent(cell: unknown): unknown {
  if (cell && typeof cell === 'object' && !Array.isArray(cell) && (cell as { type?: string }).type === 'tableCell') {
    return (cell as { content: unknown }).content;
  }
  return cell;
}

export function blocksToPlainText(blocks: AnyBlock[], max = 400): string {
  const out: string[] = [];
  const walk = (bs: AnyBlock[]) => {
    for (const b of bs) {
      if (out.join(' ').length > max) return;
      if (b.content && typeof b.content === 'object' && !Array.isArray(b.content) && b.content.type === 'tableContent') {
        for (const row of b.content.rows) out.push(row.cells.map((c) => inlineToText(cellContent(c))).join(' '));
      } else {
        const t = inlineToText(b.content);
        if (t.trim()) out.push(t.trim());
      }
      if (b.children?.length) walk(b.children);
    }
  };
  walk(blocks);
  return out.join(' ').slice(0, max);
}
