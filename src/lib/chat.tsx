import {
  Action,
  ActionPanel,
  clearSearchBar,
  Detail,
  getPreferenceValues,
  Icon,
  Keyboard,
  List,
  openCommandPreferences,
} from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { useEffect, useRef, useState } from "react";
import { ask } from "./ask";
import { literalMarkdown, withoutImages } from "./literal-markdown";
import { quickAIPrompt } from "./prompts";
import { readSelection } from "./selection";

interface Turn {
  id: string;
  question: string;
  answer: string;
  status: "loading" | "done" | "stopped" | "failed";
  error?: string;
  /** Text selected in the app behind Raycast, sent along with the question. */
  selection?: string;
}

const ICONS = { loading: Icon.CircleProgress, done: Icon.SpeechBubble, stopped: Icon.Stop, failed: Icon.Warning };

const newTurn = (id: number, question: string, selection?: string): Turn => ({
  id: String(id),
  question,
  selection,
  answer: "",
  status: "loading",
});

/** A chat with the search bar as its input. The newest question is on top. */
export function Chat({ question }: { question?: string }) {
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>(() => (question ? [newTurn(1, question)] : []));
  const [selectedId, setSelectedId] = useState(turns[0]?.id);
  const prefilled = useRef(question);
  const nextId = useRef(2);
  const request = useRef<AbortController>(null);
  const [isReading, setIsReading] = useState(false);
  // The chat can change while the selection is being read, so sending needs the current turns.
  const currentTurns = useRef(turns);
  currentTurns.current = turns;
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
    // Selected text is often written by someone else, and must not decide what is sent to the web.
    const hasSelection = [...earlier, turn].some(({ selection }) => selection);
    request.current?.abort();
    const { signal } = (request.current = new AbortController());
    try {
      const answer = await ask(
        {
          model: quickModel,
          effort: quickEffort,
          webSearch: webSearch && !hasSelection,
          system: quickAIPrompt(),
          prompt: transcript(turn, earlier),
        },
        { signal, onText: (answer) => !signal.aborted && update(turn.id, { answer }) },
      );
      if (!signal.aborted) update(turn.id, { answer, status: "done" });
    } catch (error) {
      if (signal.aborted) update(turn.id, { status: "stopped" });
      else update(turn.id, { status: "failed", error: error instanceof Error ? error.message : String(error) });
    }
  }

  function send(question: string, selection?: string) {
    const turn = newTurn(nextId.current++, question, selection);
    const earlier = currentTurns.current;
    setTurns((turns) => [...turns, turn]);
    setSelectedId(turn.id);
    run(turn, earlier);
  }

  async function sendWithSelection() {
    setIsReading(true);
    setText("");
    try {
      send(draft, await readSelection());
    } catch (error) {
      setText((text) => text || draft);
      showFailureToast(error, { title: "Couldn't read the selected text" });
    } finally {
      setIsReading(false);
    }
  }

  function retry(turn: Turn) {
    const again = newTurn(nextId.current++, turn.question, turn.selection);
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

  const sendActions = draft && !isReading && (
    <>
      <Action
        title="Send"
        icon={Icon.ArrowUp}
        onAction={() => {
          setText("");
          send(draft);
        }}
      />
      <Action title="Send with Selected Text" icon={Icon.Text} onAction={sendWithSelection} />
    </>
  );
  const settingsAction = (
    <Action title="Change Model or Reasoning" icon={Icon.Gear} onAction={() => openCommandPreferences()} />
  );

  return (
    <List
      navigationTitle="Quick AI"
      isLoading={isLoading || isReading}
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
        description="Press Return to send, or ⌘ Return to include the text selected in your app"
        actions={
          <ActionPanel>
            {sendActions}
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
              {sendActions}
              {turn.answer && turn.status !== "loading" && (
                <>
                  <PasteAnswer turn={turn} />
                  {/* The second action, so ⌘Return opens it while the search bar is empty. */}
                  <Action.Push title="Show Full Width" icon={Icon.Maximize} target={<FullWidth turn={turn} />} />
                  <CopyAnswer turn={turn} />
                </>
              )}
              {isLoading && <Action title="Stop" icon={Icon.Stop} onAction={() => request.current?.abort()} />}
              {turn === latest && !isLoading && !isReading && (
                <Action
                  title="Try Again"
                  icon={Icon.ArrowClockwise}
                  shortcut={Keyboard.Shortcut.Common.Refresh}
                  onAction={() => retry(turn)}
                />
              )}
              {turn.answer && !isLoading && (
                <Action.Open
                  title="Continue in Claude"
                  icon={Icon.ArrowNe}
                  shortcut={{ modifiers: ["cmd"], key: "j" }}
                  target={claudeLink(turns)}
                />
              )}
              {!isReading && (
                <Action
                  title="New Chat"
                  icon={Icon.Plus}
                  shortcut={Keyboard.Shortcut.Common.New}
                  onAction={startOver}
                />
              )}
              {settingsAction}
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}

const PasteAnswer = ({ turn }: { turn: Turn }) => <Action.Paste title="Paste Answer" content={turn.answer} />;

const CopyAnswer = ({ turn }: { turn: Turn }) => (
  <Action.CopyToClipboard title="Copy Answer" content={turn.answer} shortcut={Keyboard.Shortcut.Common.Copy} />
);

/** One finished answer without the list beside it. Esc goes back to the chat. */
function FullWidth({ turn }: { turn: Turn }) {
  return (
    <Detail
      navigationTitle="Quick AI"
      markdown={render(turn)}
      actions={
        <ActionPanel>
          <PasteAnswer turn={turn} />
          <CopyAnswer turn={turn} />
        </ActionPanel>
      }
    />
  );
}

function render({ question, selection, answer, status, error }: Turn): string {
  const parts = [`**${literalMarkdown(question.replace(/\s+/g, " "))}**`];
  if (selection)
    parts.push(`*With ${selection.length.toLocaleString("en-US")} characters of selected text, without web search*`);
  if (answer) parts.push(withoutImages(answer));
  if (status === "loading" && !answer) parts.push("*Thinking…*");
  if (status === "stopped") parts.push("*Stopped*");
  if (status === "failed") parts.push(`**Couldn't get an answer**\n\n${literalMarkdown(error ?? "")}`);
  return parts.join("\n\n");
}

const message = ({ question, selection }: Turn) =>
  selection ? `${question}\n\n<selected_text>\n${selection}\n</selected_text>` : question;

const history = (turns: Turn[]) =>
  turns.map((turn) => `User: ${message(turn)}${turn.answer && `\n\nAssistant: ${turn.answer}`}`).join("\n\n");

function transcript(turn: Turn, earlier: Turn[]): string {
  if (!earlier.length) return message(turn);
  return `<conversation>\n${history(earlier)}\n</conversation>\n\nAnswer the user's next message:\n\n${message(turn)}`;
}

/** Opens the Claude app with the chat in its message box, not sent yet. The app keeps about 14,000 characters. */
function claudeLink(turns: Turn[]): string {
  // The end of the chat matters most. The cut can split an emoji, which can't be put in a link.
  const chat = history(turns).slice(-13_000).toWellFormed();
  return `claude://claude.ai/new?q=${encodeURIComponent(`Continue this conversation:\n\n${chat}`)}`;
}
