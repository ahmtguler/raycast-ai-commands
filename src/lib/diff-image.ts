import { diffWordsWithSpace } from "diff";

type Kind = "same" | "added" | "removed";
interface Cell {
  char: string;
  width: number;
  kind: Kind;
}

const COLUMNS = 78;
const FONT_SIZE = 14;
const CELL = FONT_SIZE * 0.602; // Advance width of Menlo
const LINE = 24;
const PADDING = 6;

const COLORS = {
  light: {
    same: { text: "#2b2b2b", fill: "none" },
    added: { text: "#116329", fill: "#c9f2d3" },
    removed: { text: "#b3202c", fill: "#ffdcdc" },
  },
  dark: {
    same: { text: "#e4e4e4", fill: "none" },
    added: { text: "#7ee29a", fill: "#17452a" },
    removed: { text: "#ff9c9c", fill: "#582226" },
  },
};

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const WIDE =
  /\p{Extended_Pictographic}|[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60]/u;

const escapeXml = (text: string) =>
  text
    .replace(/[^\P{Cc}\t\n\r]/gu, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

function layout(before: string, after: string): Cell[][] {
  const lines: Cell[][] = [[]];
  let word: Cell[] = [];
  const width = (cells: Cell[]) => cells.reduce((sum, cell) => sum + cell.width, 0);

  const flush = () => {
    if (width(lines.at(-1)!) + width(word) > COLUMNS && lines.at(-1)!.length) lines.push([]);
    for (const cell of word) {
      if (width(lines.at(-1)!) + cell.width > COLUMNS) lines.push([]);
      lines.at(-1)!.push(cell);
    }
    word = [];
  };

  for (const part of diffWordsWithSpace(before, after)) {
    const kind: Kind = part.added ? "added" : part.removed ? "removed" : "same";
    for (const { segment } of graphemes.segment(part.value.replace(/\t/g, "  "))) {
      if (/^\r?\n$/.test(segment)) {
        if (kind !== "same") word.push({ char: "↵", width: 1, kind });
        flush();
        if (kind !== "removed") lines.push([]);
      } else {
        word.push({ char: segment, width: WIDE.test(segment) ? 2 : 1, kind });
        if (/\s/.test(segment)) flush();
      }
    }
  }
  flush();
  return lines;
}

/** Raycast can't colour Markdown text, so the changes are drawn as an SVG. */
export function diffImage(before: string, after: string, appearance: "light" | "dark"): string {
  const lines = layout(before.trim(), after.trim());
  const shapes: string[] = [];

  lines.forEach((line, row) => {
    const top = PADDING + row * LINE;
    let column = 0;
    for (let start = 0; start < line.length;) {
      let end = start;
      let columns = 0;
      while (end < line.length && line[end].kind === line[start].kind) columns += line[end++].width;
      const { kind } = line[start];
      const { text, fill } = COLORS[appearance][kind];
      const x = (PADDING + column * CELL).toFixed(1);
      // Renderers may collapse ordinary spaces, which would shift the text off its highlight.
      const run = line
        .slice(start, end)
        .map((cell) => cell.char)
        .join("")
        .replace(/ /g, "\u00a0");
      if (kind !== "same") {
        shapes.push(
          `<rect x="${x}" y="${top + 2}" width="${(columns * CELL).toFixed(1)}" height="${LINE - 4}" rx="3" fill="${fill}"/>`,
        );
      }
      const strike = kind === "removed" ? ' text-decoration="line-through"' : "";
      shapes.push(
        `<text x="${x}" y="${top + 17}" fill="${text}" xml:space="preserve"${strike}>${escapeXml(run)}</text>`,
      );
      column += columns;
      start = end;
    }
  });

  const width = Math.ceil(COLUMNS * CELL + PADDING * 2);
  const height = lines.length * LINE + PADDING * 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Menlo, monospace" font-size="${FONT_SIZE}">${shapes.join("")}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}
