import { getPreferenceValues } from "@raycast/api";
import { ask } from "./ask";
import { PROMPTS, type Task } from "./prompts";

type Settings = Record<"grammarModel" | "grammarEffort" | "improveModel" | "improveEffort", string>;

interface Options {
  signal?: AbortSignal;
  /** What to do with the text, for the "custom" task. */
  instruction?: string;
}

export async function rewrite(task: Task, text: string, { signal, instruction }: Options = {}): Promise<string> {
  const settings = getPreferenceValues<Settings>();
  const job = task === "grammar" ? "grammar" : "improve";
  const answer = await ask(
    {
      model: settings[`${job}Model`],
      effort: settings[`${job}Effort`],
      system: PROMPTS[task],
      prompt: (instruction ? `<instruction>\n${instruction}\n</instruction>\n` : "") + `<text>\n${text}\n</text>`,
    },
    { signal },
  );
  let edited = withoutReminders(answer, text)
    .replace(/^<text>/, "")
    .replace(/<\/text>$/, "")
    .trim();
  if (!edited) throw new Error("The model returned no text");
  // An instruction can ask for paragraphs or a longer text. A correction can't.
  if (!instruction) {
    // Models sometimes put blank lines between the lines of a message.
    if (!/\n\s*\n/.test(text.trim())) edited = edited.replace(/\n\s*\n/g, "\n");
    // Anything far longer than the original is a reply, not an edit.
    if (edited.length > text.length * 2 + 40) throw new Error("The model replied instead of editing the text");
  }

  // Keep the whitespace around the selection, so replacing it doesn't join lines or words.
  const before = text.match(/^\s*/)?.[0] ?? "";
  const after = text.match(/\s*$/)?.[0] ?? "";
  return before + edited + after;
}

/**
 * Claude Code adds a note with account details to each message, and the model sometimes repeats it.
 * That must never be pasted, so an answer with a part of it left is refused.
 */
function withoutReminders(answer: string, original: string): string {
  const blocks = /<system-reminder>[\s\S]*?<\/system-reminder>/gi;
  const mentions = (text: string) => text.match(/system-reminder/gi)?.length ?? 0;
  const expected = mentions(original); // Not zero when the author is writing about the tag.
  const clean = expected ? answer : answer.replace(blocks, "").trim();
  const isForeign = (block: string) => !original.includes(block);
  if (mentions(clean) > expected || clean.match(blocks)?.some(isForeign)) {
    throw new Error("The model returned more than the edited text. Try again.");
  }
  return clean;
}
