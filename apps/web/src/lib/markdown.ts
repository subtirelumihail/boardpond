import { BlockNoteEditor, type PartialBlock } from '@blocknote/core';
import { linksToReferences, referencesToLinks } from '../components/references';
import { drawingToDataUrl } from '../components/notes/drawing';

type Block = { type?: string; props?: Record<string, unknown>; children?: Block[] };

/** Drawings become images (an SVG data URL), which plain Markdown can show. */
function drawingsToImages(blocks: unknown[]): unknown[] {
  return (blocks as Block[]).map((b) =>
    b?.type === 'drawing'
      ? { type: 'image', props: { url: drawingToDataUrl(b.props?.data, Number(b.props?.height) || 360), name: 'Drawing' }, children: [] }
      : b?.children?.length
        ? { ...b, children: drawingsToImages(b.children) }
        : b,
  );
}

let headless: BlockNoteEditor | null = null;
const editor = () => (headless ??= BlockNoteEditor.create());

/** Markdown from stored blocks, without needing a mounted editor. */
export function blocksToMarkdown(blocks: unknown[]): string {
  // References become `[WEB-12](#pb:story/…)` links (the plain editor here doesn't know references).
  return blocks.length ? editor().blocksToMarkdownLossy(referencesToLinks(drawingsToImages(blocks)) as PartialBlock[]) : '';
}

/** Blocks from Markdown (descriptions written by the CLI / AI agents are Markdown text). */
export function markdownToBlocks(md: string): PartialBlock[] {
  try {
    const blocks = editor().tryParseMarkdownToBlocks(md) as PartialBlock[];
    if (blocks.length) return linksToReferences(blocks) as PartialBlock[];
  } catch {
    /* fall back to plain paragraphs */
  }
  return md.split('\n').map((line) => ({ type: 'paragraph', content: line }));
}
