import type { LaunchProps } from "@raycast/api";
import { Chat } from "./lib/chat";

export default function Command(props: LaunchProps<{ arguments: { question?: string } }>) {
  const question = (props.arguments.question || props.fallbackText || "").trim();
  return <Chat question={question || undefined} />;
}
