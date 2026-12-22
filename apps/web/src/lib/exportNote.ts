import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import { drawingToSvg } from '../components/notes/drawing';
import { cellContent, inlineToText, referenceToText, type AnyBlock, type Inline, type InlineLink, type InlineText } from './blocks';

/* ---------------------------------- Markdown --------------------------------- */

export function noteToMarkdown(title: string, bodyMarkdown: string): string {
  const head = title.trim() ? `# ${title.trim()}\n\n` : '';
  return head + bodyMarkdown.trim() + '\n';
}

/* ------------------------------------ PDF ------------------------------------ */

const COLORS: Record<string, string> = {
  gray: '#787774', brown: '#9f6b53', red: '#d44c47', orange: '#d9730d', yellow: '#cb912f',
  green: '#448361', blue: '#337ea9', purple: '#9065b0', pink: '#c14c8a',
};
const BG: Record<string, string> = {
  gray: '#f1f1ef', brown: '#f4eeee', red: '#fbe4e4', orange: '#faebdd', yellow: '#fbf3db',
  green: '#edf3ec', blue: '#e7f3f8', purple: '#f6f3f9', pink: '#faf1f5',
};

function inlineRuns(content: unknown): Content[] {
  if (typeof content === 'string') return [{ text: content }];
  if (!Array.isArray(content)) return [];
  const runs: Content[] = [];
  const styled = (t: InlineText, link?: string): Content => {
    const s = t.styles ?? {};
    const deco: string[] = [];
    if (s.underline || link) deco.push('underline');
    if (s.strike) deco.push('lineThrough');
    return {
      text: t.text,
      bold: s.bold ? true : undefined,
      italics: s.italic ? true : undefined,
      decoration: deco.length ? (deco[0] as 'underline' | 'lineThrough') : undefined,
      color: link ? '#2f6fd6' : typeof s.textColor === 'string' && s.textColor !== 'default' ? COLORS[s.textColor] : undefined,
      background: s.code ? '#f0f0ee' : typeof s.backgroundColor === 'string' && s.backgroundColor !== 'default' ? BG[s.backgroundColor] : undefined,
      font: s.code ? 'Roboto' : undefined,
      link,
    } as Content;
  };
  for (const c of content as Inline[]) {
    if (c.type === 'text') runs.push(styled(c as InlineText));
    else if (c.type === 'link') for (const t of (c as InlineLink).content) runs.push(styled(t, (c as InlineLink).href));
    else if (c.type === 'reference') runs.push({ text: referenceToText(c), bold: true, color: '#4f46e5' } as Content);
  }
  return runs;
}

const HEADING_SIZE: Record<number, number> = { 1: 22, 2: 17, 3: 14, 4: 12.5, 5: 12, 6: 11.5 };

function blockColor(b: AnyBlock) {
  const tc = b.props?.textColor as string | undefined;
  return tc && tc !== 'default' ? COLORS[tc] : undefined;
}

function alignment(b: AnyBlock) {
  const a = b.props?.textAlignment as string | undefined;
  return a === 'center' || a === 'right' || a === 'justify' ? a : undefined;
}

function convertBlocks(blocks: AnyBlock[]): Content[] {
  const out: Content[] = [];
  let i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    // Group consecutive list items of the same kind into one list.
    if (b.type === 'bulletListItem' || b.type === 'numberedListItem' || b.type === 'toggleListItem') {
      const kind = b.type;
      const items: Content[] = [];
      const start = (b.props?.start as number | undefined) ?? 1;
      while (i < blocks.length && blocks[i].type === kind) {
        const it = blocks[i];
        const children = it.children?.length ? convertBlocks(it.children) : [];
        items.push({ stack: [{ text: inlineRuns(it.content), color: blockColor(it) }, ...children], margin: [0, 1, 0, 1] });
        i++;
      }
      out.push(kind === 'numberedListItem' ? { ol: items, start, margin: [0, 2, 0, 6] } : { ul: items, margin: [0, 2, 0, 6] });
      continue;
    }
    out.push(...convertBlock(b));
    i++;
  }
  return out;
}

function convertBlock(b: AnyBlock): Content[] {
  const children = b.children?.length ? [{ stack: convertBlocks(b.children), margin: [16, 0, 0, 0] } as Content] : [];
  switch (b.type) {
    case 'heading': {
      const level = Number(b.props?.level ?? 1);
      return [
        { text: inlineRuns(b.content), fontSize: HEADING_SIZE[level] ?? 12, bold: true, margin: [0, level === 1 ? 14 : 10, 0, 6], color: blockColor(b), alignment: alignment(b) } as Content,
        ...children,
      ];
    }
    case 'checkListItem': {
      const checked = !!b.props?.checked;
      return [
        {
          columns: [
            {
              width: 16,
              canvas: [
                { type: 'rect', x: 0, y: 2, w: 10, h: 10, r: 2, lineColor: checked ? '#5b5bd6' : '#9a9aa3', lineWidth: 1, color: checked ? '#5b5bd6' : undefined },
                ...(checked ? [{ type: 'polyline' as const, lineWidth: 1.4, lineColor: '#ffffff', points: [{ x: 2.5, y: 7 }, { x: 4.5, y: 9.3 }, { x: 8, y: 4.5 }] }] : []),
              ],
            },
            { text: inlineRuns(b.content), color: checked ? '#8a8a93' : undefined, decoration: checked ? 'lineThrough' : undefined },
          ],
          margin: [0, 2, 0, 2],
        } as Content,
        ...children,
      ];
    }
    case 'quote':
      return [
        {
          table: { widths: ['*'], body: [[{ text: inlineRuns(b.content), italics: true, color: '#55555e' }]] },
          layout: { vLineWidth: (i: number) => (i === 0 ? 2.5 : 0), hLineWidth: () => 0, vLineColor: () => '#d0d0d6', paddingLeft: () => 10 },
          margin: [0, 4, 0, 8],
        } as Content,
        ...children,
      ];
    case 'codeBlock':
      return [
        {
          table: { widths: ['*'], body: [[{ text: inlineToText(b.content), fontSize: 9.5, preserveLeadingSpaces: true, color: '#2b2b33' }]] },
          layout: { hLineWidth: () => 0, vLineWidth: () => 0, fillColor: () => '#f4f4f2', paddingLeft: () => 10, paddingRight: () => 10, paddingTop: () => 8, paddingBottom: () => 8 },
          margin: [0, 4, 0, 8],
        } as Content,
      ];
    case 'divider':
      return [{ canvas: [{ type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.7, lineColor: '#dddde2' }], margin: [0, 8, 0, 8] } as Content];
    case 'table': {
      const tc = b.content as { type: string; rows: { cells: unknown[] }[] } | undefined;
      if (!tc || tc.type !== 'tableContent' || !tc.rows.length) return [];
      const cols = Math.max(...tc.rows.map((r) => r.cells.length));
      const body = tc.rows.map((r) => {
        const cells = r.cells.map((c) => ({ text: inlineRuns(cellContent(c)), margin: [4, 3, 4, 3] }) as Content);
        while (cells.length < cols) cells.push({ text: '' });
        return cells;
      });
      return [
        {
          table: { widths: Array(cols).fill('*'), body, headerRows: b.props?.headerRows ? 1 : 0 },
          layout: { hLineColor: () => '#dddde2', vLineColor: () => '#dddde2', hLineWidth: () => 0.7, vLineWidth: () => 0.7 },
          margin: [0, 4, 0, 10],
        } as Content,
      ];
    }
    case 'image': {
      const url = String(b.props?.url ?? '');
      const caption = String(b.props?.caption ?? '');
      const parts: Content[] = [];
      if (/^data:image\/(png|jpe?g);/i.test(url)) parts.push({ image: url, fit: [515, 420], alignment: 'center', margin: [0, 6, 0, 4] } as Content);
      else if (url) parts.push({ text: url, link: url, color: '#2f6fd6', fontSize: 9.5 } as Content);
      if (caption) parts.push({ text: caption, italics: true, color: '#77777f', fontSize: 9.5, alignment: 'center', margin: [0, 0, 0, 8] } as Content);
      return parts;
    }
    case 'drawing':
      return [{ svg: drawingToSvg(b.props?.data, Number(b.props?.height) || 360), fit: [515, 600], alignment: 'center', margin: [0, 6, 0, 8] } as Content, ...children];
    case 'video':
    case 'audio':
    case 'file': {
      const url = String(b.props?.url ?? '');
      const name = String(b.props?.name || b.props?.caption || url || b.type);
      return url && !url.startsWith('data:') ? [{ text: name, link: url, color: '#2f6fd6', margin: [0, 2, 0, 6] } as Content] : [{ text: name, margin: [0, 2, 0, 6] } as Content];
    }
    case 'paragraph':
    default: {
      const runs = inlineRuns(b.content);
      return [
        { text: runs.length ? runs : ' ', margin: [0, 2, 0, 6], color: blockColor(b), alignment: alignment(b) } as Content,
        ...children,
      ];
    }
  }
}

export async function noteToPdfBlob(title: string, blocks: AnyBlock[], meta?: string): Promise<Blob> {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import('pdfmake/build/pdfmake'),
    import('pdfmake/build/vfs_fonts'),
  ]);
  pdfMake.addVirtualFileSystem(vfs);

  const doc: TDocumentDefinitions = {
    info: { title: title || 'Untitled' },
    pageSize: 'A4',
    pageMargins: [40, 48, 40, 48],
    defaultStyle: { font: 'Roboto', fontSize: 11, lineHeight: 1.3, color: '#1b1b1f' },
    content: [
      { text: title || 'Untitled', fontSize: 26, bold: true, margin: [0, 0, 0, 4] },
      ...(meta ? [{ text: meta, fontSize: 9.5, color: '#8a8a93', margin: [0, 0, 0, 14] } as Content] : []),
      ...convertBlocks(blocks),
    ],
    footer: (page, pages) => ({ text: `${page} / ${pages}`, alignment: 'center', fontSize: 8.5, color: '#9a9aa3', margin: [0, 16, 0, 0] }),
  };
  return pdfMake.createPdf(doc).getBlob();
}
