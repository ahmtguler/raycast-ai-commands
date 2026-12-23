/**
 * Markdown that shows the text exactly as written. Otherwise an image link in the
 * text would load from the web, and Markdown syntax would disappear from the preview.
 */
export function literalMarkdown(text: string): string {
  return (
    text
      // Entities rather than backslashes, because Raycast reads \( and \[ as LaTeX.
      .replace(/[!-/:-@[-`{-~]/g, (char) => `&#${char.charCodeAt(0)};`)
      .replace(/\t/g, "  ")
      .replace(/^ +| {2,}/gm, (spaces) => "\u00a0".repeat(spaces.length))
      .replace(/\r?\n/g, "  \n")
      .replace(/^ {2}$/gm, "\u00a0  ")
  );
}

/**
 * Keep the formatting of an answer, but never load an image from the web to show it.
 * An invisible character breaks up image and HTML syntax without changing how the text looks.
 * Code blocks get it too, because guessing where Raycast sees one could let an image through.
 * Copy and paste actions must use the original text.
 */
export function withoutImages(markdown: string): string {
  return markdown.replace(/!(?=\[)|<(?=[a-z!/?])/gi, "$&\u2060");
}
