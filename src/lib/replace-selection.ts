import { Clipboard, closeMainWindow, getFrontmostApplication, showHUD, showToast, Toast } from "@raycast/api";
import { rewrite } from "./rewrite";
import type { Task } from "./prompts";
import { deselect, readField, readSelection, selectField } from "./selection";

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

export async function replaceSelection(task: Task, progress: string, target: Target = "selection") {
  try {
    const app = await frontmostApp();
    await closeMainWindow();
    const { original, wholeField } = await read(target);
    await showToast({ style: Toast.Style.Animated, title: progress });

    const edited = await rewrite(task, original);
    if (edited === original) {
      await showHUD("No changes needed");
    } else if ((await frontmostApp()) !== app) {
      // Pasting now would put the text in whichever app the user moved to.
      await Clipboard.copy(edited);
      await showHUD("You switched apps, so the result was copied instead");
    } else if ((await (wholeField ? selectField() : readSelection()).catch(() => "")) !== original) {
      // The user typed or clicked elsewhere, so pasting would lose text or put the result in the wrong place.
      if (wholeField) await deselect();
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
