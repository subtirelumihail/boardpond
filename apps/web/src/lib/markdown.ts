import { BlockNoteEditor, type PartialBlock } from '@blocknote/core';
import { linksToReferences, referencesToLinks } from '../components/references';

let headless: BlockNoteEditor | null = null;
const editor = () => (headless ??= BlockNoteEditor.create());

/** Markdown from stored blocks, without needing a mounted editor. */
export function blocksToMarkdown(blocks: unknown[]): string {
  // References become `[WEB-12](#pb:story/…)` links (the plain editor here doesn't know references).
  return blocks.length ? editor().blocksToMarkdownLossy(referencesToLinks(blocks) as PartialBlock[]) : '';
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
