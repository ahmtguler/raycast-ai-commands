import { type LaunchProps, useNavigation } from "@raycast/api";
import { Conversation, QuestionInput } from "./lib/conversation";

export default function Command({
  arguments: { question },
  fallbackText,
}: LaunchProps<{ arguments: { question?: string } }>) {
  const { push } = useNavigation();
  const text = (question || fallbackText || "").trim();
  if (text) return <Conversation question={text} />;
  return (
    <QuestionInput placeholder="Ask anything…" onSubmit={(question) => push(<Conversation question={question} />)} />
  );
}
