/**
 * Pasting: BlockNote reads the plain-text copy as Markdown whenever it *looks* like Markdown (a numbered
 * list, `*word*`…), even when the clipboard also has the formatted (HTML) copy, so pasting from a web
 * page or a document lost bold, links and so on. Prefer the formatted copy; plain text from code
 * editors and the like (no HTML) is still read as Markdown.
 */
export const pasteHandler = ({ defaultPasteHandler }: { defaultPasteHandler: (o?: { prioritizeMarkdownOverHTML?: boolean; plainTextAsMarkdown?: boolean }) => boolean | undefined }) =>
  defaultPasteHandler({ prioritizeMarkdownOverHTML: false, plainTextAsMarkdown: true });

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
