import { getPreferenceValues } from "@raycast/api";
import { replaceSelection } from "./lib/replace-selection";

export default () => {
  const { preferSelection } = getPreferenceValues<{ preferSelection: boolean }>();
  return replaceSelection("grammar", "Fixing grammar…", { target: preferSelection ? "selection-or-field" : "field" });
};
