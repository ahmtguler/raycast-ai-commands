import { Clipboard, closeMainWindow, getFrontmostApplication, showHUD, showToast, Toast } from "@raycast/api";
import { rewrite } from "./rewrite";
import type { Task } from "./prompts";
import { deselect, readField, readSelection, secondsSinceTyping, selectField } from "./selection";

type Target = "selection" | "field" | "selection-or-field";

const frontmostApp = () =>
  getFrontmostApplication().then(
    (app) => app.bundleId ?? app.path,
    () => undefined,
  );

async function read(target: Target): Promise<{ original: string; wholeField: boolean }> {
  if (target !== "field") {
    const selected = await readSelection().catch((error) => {
      if (target === "selection") throw error;
    });
    if (selected) return { original: selected, wholeField: false };
  }
  return { original: await readField(), wholeField: true };
}

async function isUnchanged(original: string, wholeField: boolean, readAt: number): Promise<boolean> {
  if (!wholeField) return (await readSelection().catch(() => "")) === original;
  // Checking selects the whole field, and the next key would erase it, so don't check while the user is typing.
  if ((await secondsSinceTyping()) < (Date.now() - readAt) / 1000) return false;
  const unchanged = (await selectField().catch(() => "")) === original;
  if (!unchanged) await deselect();
  return unchanged;
}

interface Options {
  target?: Target;
  /** What to do with the text, for the "custom" task. */
  instruction?: string;
}

export async function replaceSelection(
  task: Task,
  progress: string,
  { target = "selection", instruction }: Options = {},
) {
  try {
    if (task === "custom" && !instruction) throw new Error("Type what to do with the text");
    const app = await frontmostApp();
    await closeMainWindow();
    const { original, wholeField } = await read(target);
    const readAt = Date.now();
    await showToast({ style: Toast.Style.Animated, title: progress });

    const edited = await rewrite(task, original, { instruction });
    if (edited === original) {
      await showHUD("No changes needed");
    } else if ((await frontmostApp()) !== app) {
      // Pasting now would put the text in whichever app the user moved to.
      await Clipboard.copy(edited);
      await showHUD("You switched apps, so the result was copied instead");
    } else if (!(await isUnchanged(original, wholeField, readAt))) {
      // Pasting now would lose what the user typed, or put the result in the wrong place.
      await Clipboard.copy(edited);
      await showHUD("The text changed, so the result was copied instead");
    } else {
      await Clipboard.paste(edited);
      await showHUD("Text replaced");
    }
  } catch (error) {
    await showToast({
      style: Toast.Style.Failure,
      title: "Couldn't edit the text",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}
