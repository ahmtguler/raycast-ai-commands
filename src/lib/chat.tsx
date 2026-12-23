import {
  Action,
  ActionPanel,
  clearSearchBar,
  getPreferenceValues,
  Icon,
  Keyboard,
  List,
  openCommandPreferences,
} from "@raycast/api";
import { useEffect, useRef, useState } from "react";
import { ask } from "./ask";
import { literalMarkdown, withoutImages } from "./literal-markdown";
import { quickAIPrompt } from "./prompts";

interface Turn {
  id: string;
  question: string;
  answer: string;
  status: "loading" | "done" | "stopped" | "failed";
  error?: string;
}

const ICONS = { loading: Icon.CircleProgress, done: Icon.SpeechBubble, stopped: Icon.Stop, failed: Icon.Warning };

const newTurn = (id: number, question: string): Turn => ({ id: String(id), question, answer: "", status: "loading" });

/** A chat with the search bar as its input. The newest question is on top. */
export function Chat({ question }: { question?: string }) {
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>(() => (question ? [newTurn(1, question)] : []));
  const [selectedId, setSelectedId] = useState(turns[0]?.id);
  const prefilled = useRef(question);
  const nextId = useRef(2);
  const request = useRef<AbortController>(null);
  const latest = turns.at(-1);
  const isLoading = latest?.status === "loading";
  const draft = text.trim();

  useEffect(() => {
    if (latest) run(latest, []);
    return () => request.current?.abort();
  }, []);

  // Raycast fills the search bar with the text that opened the chat, which has already been sent.
  useEffect(() => {
    if (!draft || draft !== prefilled.current) return;
    prefilled.current = undefined;
    setText("");
    clearSearchBar();
  }, [draft]);

  function update(id: string, changes: Partial<Turn>) {
    setTurns((turns) => turns.map((turn) => (turn.id === id ? { ...turn, ...changes } : turn)));
  }

  async function run(turn: Turn, earlier: Turn[]) {
    const { quickModel, quickEffort, webSearch } = getPreferenceValues<{
      quickModel: string;
      quickEffort: string;
      webSearch: boolean;
    }>();
    request.current?.abort();
    const { signal } = (request.current = new AbortController());
    try {
      const answer = await ask(
        {
          model: quickModel,
          effort: quickEffort,
          webSearch,
          system: quickAIPrompt(),
          prompt: transcript(turn.question, earlier),
        },
        { signal, onText: (answer) => !signal.aborted && update(turn.id, { answer }) },
      );
      if (!signal.aborted) update(turn.id, { answer, status: "done" });
    } catch (error) {
      if (signal.aborted) update(turn.id, { status: "stopped" });
      else update(turn.id, { status: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  }

  function send() {
    const turn = newTurn(nextId.current++, draft);
    setText("");
    setTurns([...turns, turn]);
    setSelectedId(turn.id);
    run(turn, turns);
  }

  function retry(turn: Turn) {
    const again = newTurn(nextId.current++, turn.question);
    const earlier = turns.slice(0, -1);
    setTurns([...earlier, again]);
    setSelectedId(again.id);
    run(again, earlier);
  }

  function startOver() {
    request.current?.abort();
    setText("");
    setTurns([]);
  }

  const sendAction = draft && <Action title="Send" icon={Icon.ArrowUp} onAction={send} />;
  const settingsAction = (
    <Action title="Change Model or Reasoning" icon={Icon.Gear} onAction={() => openCommandPreferences()} />
  );

  return (
    <List
      navigationTitle="Quick AI"
      isLoading={isLoading}
      isShowingDetail={turns.length > 0}
      filtering={false}
      searchText={text}
      onSearchTextChange={setText}
      searchBarPlaceholder={turns.length ? "Reply…" : "Ask anything…"}
      selectedItemId={selectedId}
      onSelectionChange={(id) => id && setSelectedId(id)}
    >
      <List.EmptyView
        icon={Icon.Stars}
        title="Ask anything"
        description="Type a question and press Return"
        actions={
          <ActionPanel>
            {sendAction}
            {settingsAction}
          </ActionPanel>
        }
      />
      {turns.toReversed().map((turn) => (
        <List.Item
          key={turn.id}
          id={turn.id}
          icon={ICONS[turn.status]}
          title={turn.question}
          detail={<List.Item.Detail markdown={render(turn)} />}
          actions={
            <ActionPanel>
              {sendAction}
              {turn.answer && turn.status !== "loading" && (
                <>
                  <Action.Paste title="Paste Answer" content={turn.answer} />
                  <Action.CopyToClipboard title="Copy Answer" content={turn.answer} />
                </>
              )}
              {isLoading && <Action title="Stop" icon={Icon.Stop} onAction={() => request.current?.abort()} />}
              {turn === latest && !isLoading && (
                <Action
                  title="Try Again"
                  icon={Icon.ArrowClockwise}
                  shortcut={Keyboard.Shortcut.Common.Refresh}
                  onAction={() => retry(turn)}
                />
              )}
              <Action title="New Chat" icon={Icon.Plus} shortcut={Keyboard.Shortcut.Common.New} onAction={startOver} />
              {settingsAction}
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}

function render({ question, answer, status, error }: Turn): string {
  const parts = [`**${literalMarkdown(question.replace(/\s+/g, " "))}**`];
  if (answer) parts.push(withoutImages(answer));
  if (status === "loading" && !answer) parts.push("*Thinking…*");
  if (status === "stopped") parts.push("*Stopped*");
  if (status === "failed") parts.push(`**Couldn't get an answer**\n\n${literalMarkdown(error ?? "")}`);
  return parts.join("\n\n");
}

function transcript(question: string, turns: Turn[]): string {
  const earlier = turns.filter(({ answer }) => answer);
  if (!earlier.length) return question;
  const history = earlier.map(({ question, answer }) => `User: ${question}\n\nAssistant: ${answer}`).join("\n\n");
  return `<conversation>\n${history}\n</conversation>\n\nAnswer the user's next message:\n\n${question}`;
}
