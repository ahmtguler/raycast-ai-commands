import { getSelectedText } from "@raycast/api";
import { runAppleScript } from "@raycast/utils";

const MAX_FIELD_LENGTH = 10_000;
const RIGHT_ARROW = 124;

export async function readSelection(): Promise<string> {
  const text = await getSelectedText().catch(() => "");
  if (!text.trim()) throw new Error("Select some text first");
  return text;
}

/** Select everything in the focused field and return it. The text stays selected. */
export async function selectField(): Promise<string> {
  await press('keystroke "a" using command down');
  const text = await getSelectedText().catch(() => "");
  if (!text.trim()) throw new Error("No text found in this field");
  return text;
}

/** Read the whole field, leaving the cursor at its end. */
export async function readField(): Promise<string> {
  const text = await selectField();
  await deselect();
  // Select All in an editor or on a web page takes the whole document, which is never meant here.
  if (text.length > MAX_FIELD_LENGTH) throw new Error("This field is too long. Select the part to fix.");
  return text;
}

/** Seconds since the last key press, or Infinity if that can't be read. */
export async function secondsSinceTyping(): Promise<number> {
  const script = 'ObjC.import("CoreGraphics"); $.CGEventSourceSecondsSinceLastEventType(1, 10)';
  const seconds = await runAppleScript(script, { language: "JavaScript" }).catch(() => "");
  return parseFloat(seconds) || Infinity;
}

/** Move the cursor to the end of the selection, so that typing can't erase the text. */
export async function deselect() {
  await press(`key code ${RIGHT_ARROW}`);
}

async function press(keys: string) {
  await runAppleScript(`tell application "System Events" to ${keys}\ndelay 0.1`);
}
