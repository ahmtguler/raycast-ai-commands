import { getPreferenceValues } from "@raycast/api";
import { ask } from "./ask";
import { PROMPTS, type Task } from "./prompts";

type Settings = Record<`${Task}Model` | `${Task}Effort`, string>;

export async function rewrite(task: Task, text: string, signal?: AbortSignal): Promise<string> {
  const settings = getPreferenceValues<Settings>();
  const answer = await ask(
    {
      model: settings[`${task}Model`],
      effort: settings[`${task}Effort`],
      system: PROMPTS[task],
      prompt: `<text>\n${text}\n</text>`,
    },
    { signal },
  );
  let edited = answer
    // Claude Code adds a note with account details to each message, and the model sometimes repeats it.
    .replace(/^<system-reminder>[\s\S]*?<\/system-reminder>\s*/, "")
    .replace(/^<text>/, "")
    .replace(/<\/text>$/, "")
    .trim();
  // Models sometimes put blank lines between the lines of a message.
  if (!/\n\s*\n/.test(text.trim())) edited = edited.replace(/\n\s*\n/g, "\n");
  if (!edited) throw new Error("The model returned no text");
  // A correction stays close to the original length. Anything far longer is a reply, not an edit.
  if (edited.length > text.length * 2 + 40) throw new Error("The model replied instead of editing the text");

  // Keep the whitespace around the selection, so replacing it doesn't join lines or words.
  const before = text.match(/^\s*/)?.[0] ?? "";
  const after = text.match(/\s*$/)?.[0] ?? "";
  return before + edited + after;
}
