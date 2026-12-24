import type { LaunchProps } from "@raycast/api";
import { replaceSelection } from "./lib/replace-selection";

export default (props: LaunchProps<{ arguments: { instruction: string } }>) =>
  replaceSelection("custom", "Editing…", { instruction: props.arguments.instruction.trim() });
