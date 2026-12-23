import {
  Action,
  ActionPanel,
  Detail,
  getPreferenceValues,
  Icon,
  List,
  openCommandPreferences,
  useNavigation,
  Keyboard,
} from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { ask } from "./ask";
import { literalMarkdown, withoutImages } from "./literal-markdown";
import { quickAIPrompt } from "./prompts";

interface Turn {
  question: string;
  answer: string;
}

export function QuestionInput({
  placeholder,
  onSubmit,
}: {
  placeholder: string;
  onSubmit: (question: string) => void;
}) {
  const [text, setText] = useState("");
  const question = text.trim();
  return (
    <List searchText={text} onSearchTextChange={setText} searchBarPlaceholder={placeholder} filtering={false}>
      {question ? (
        <List.Item
          icon={Icon.Stars}
          title={question}
          accessories={[{ text: "Ask" }]}
          actions={
            <ActionPanel>
              <Action title="Ask" icon={Icon.Stars} onAction={() => onSubmit(question)} />
              <Action title="Change Model or Reasoning" icon={Icon.Gear} onAction={openCommandPreferences} />
            </ActionPanel>
          }
        />
      ) : (
        <List.EmptyView icon={Icon.Stars} title={placeholder} description="Type a question and press Return" />
      )}
    </List>
  );
}

export function Conversation({ question }: { question: string }) {
  const { push, pop } = useNavigation();
  const [turns, setTurns] = useState<Turn[]>([{ question, answer: "" }]);
  const [attempt, setAttempt] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController>(null);
  const { answer } = turns[turns.length - 1];

  const setAnswer = (answer: string) =>
    setTurns((turns) => [...turns.slice(0, -1), { ...turns[turns.length - 1], answer }]);

  useEffect(() => {
    const { quickModel, quickEffort, webSearch } = getPreferenceValues<{
      quickModel: string;
      quickEffort: string;
      webSearch: boolean;
    }>();
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setIsLoading(true);
    setError(undefined);
    setAnswer("");

    ask(
      { model: quickModel, effort: quickEffort, webSearch, system: quickAIPrompt(), prompt: transcript(turns) },
      { signal, onText: (text) => !signal.aborted && setAnswer(text) },
    )
      .then((text) => !signal.aborted && setAnswer(text))
      .catch((error) => !signal.aborted && setError(error instanceof Error ? error.message : String(error)))
      .finally(() => request.current === controller && setIsLoading(false));
    return () => controller.abort();
  }, [turns.length, attempt]);

  const askFollowUp = () =>
    push(
      <QuestionInput
        placeholder="Ask a follow-up…"
        onSubmit={(question) => {
          pop();
          setTurns((turns) => [...turns, { question, answer: "" }]);
        }}
      />,
    );

  return (
    <Detail
      navigationTitle="Quick AI"
      isLoading={isLoading}
      markdown={render(turns, isLoading, error)}
      actions={
        <ActionPanel>
          {answer && !isLoading && (
            <>
              <Action.Paste title="Paste Answer" content={answer} />
              <Action.CopyToClipboard title="Copy Answer" content={answer} />
              <Action
                title="Ask Follow-Up"
                icon={Icon.SpeechBubble}
                shortcut={{ modifiers: ["cmd"], key: "f" }}
                onAction={askFollowUp}
              />
            </>
          )}
          {isLoading ? (
            <Action title="Stop" icon={Icon.Stop} onAction={() => request.current?.abort()} />
          ) : (
            <Action
              title="Try Again"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={() => setAttempt(attempt + 1)}
            />
          )}
          <Action title="Change Model or Reasoning" icon={Icon.Gear} onAction={openCommandPreferences} />
        </ActionPanel>
      }
    />
  );
}

/** The newest answer comes first, because the view can't scroll down by itself. */
function render(turns: Turn[], isLoading: boolean, error?: string): string {
  const markdown = turns
    .map(({ question, answer }, index) => {
      const isLast = index === turns.length - 1;
      const parts = [`### ${literalMarkdown(question.replace(/\s+/g, " "))}`];
      if (answer) parts.push(answer);
      if (isLast && error) parts.push(`**Couldn't get an answer**\n\n${literalMarkdown(error)}`);
      else if (!answer) parts.push(isLast && isLoading ? "*Thinking…*" : "*Stopped*");
      return parts.join("\n\n");
    })
    .reverse()
    .join("\n\n---\n\n");
  // Checked as one document, because a code block left open in one answer runs into the next.
  return withoutImages(markdown);
}

function transcript(turns: Turn[]): string {
  const { question } = turns[turns.length - 1];
  const earlier = turns.slice(0, -1).filter(({ answer }) => answer);
  if (!earlier.length) return question;
  const history = earlier.map(({ question, answer }) => `User: ${question}\n\nAssistant: ${answer}`).join("\n\n");
  return `<conversation>\n${history}\n</conversation>\n\nAnswer the user's next message:\n\n${question}`;
}
