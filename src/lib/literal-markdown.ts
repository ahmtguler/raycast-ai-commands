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
 * Keep the formatting of a whole document, but never load an image from the web to show it.
 * An invisible character breaks up image and HTML syntax without changing how the text looks.
 */
export function withoutImages(markdown: string): string {
  const lines = markdown.split(/\r\n|\r|\n/);
  const isCode = findCode(lines);
  return lines
    .map((line, index) => (isCode[index] ? line : line.replace(/!(?=\[)|<(?=[a-z!/?])/gi, "$&\u2060")))
    .join("\n");
}

/** Mark the lines in fenced code blocks, which are safe and should stay exact for copying. */
function findCode(lines: string[]): boolean[] {
  let fence = "";
  const isCode: boolean[] = [];
  for (const line of lines) {
    const start = line.match(/^`{3,}/)?.[0] ?? "";
    const opens = !fence && start && !line.slice(start.length).includes("`");
    const closes = fence && start.length >= fence.length && !line.slice(start.length).trim();
    // Indented, nested or unusual fences are easy to misread, so then nothing counts as code.
    if (/```|~~~/.test(line) && !opens && !closes) return [];
    isCode.push(Boolean(fence) && !closes);
    if (opens) fence = start;
    else if (closes) fence = "";
  }
  return isCode;
}
