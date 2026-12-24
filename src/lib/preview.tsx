import { Action, ActionPanel, Detail, environment, Icon, openExtensionPreferences, Keyboard } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useRef, useState } from "react";
import { rewrite } from "./rewrite";
import { diffImage } from "./diff-image";
import { literalMarkdown } from "./literal-markdown";
import type { Task } from "./prompts";
import { readSelection } from "./selection";

interface Props {
  task: Task;
  title: string;
  progress: string;
  showChanges: boolean;
}

export function Preview({ task, title, progress, showChanges }: Props) {
  const [changesVisible, setChangesVisible] = useState(showChanges);
  const selection = useRef<string>(undefined);
  const abortable = useRef<AbortController>(null);

  const { data, error, isLoading, revalidate } = usePromise(
    async (task: Task) => {
      const signal = abortable.current?.signal;
      const original = (selection.current ??= await readSelection());
      return { original, edited: await rewrite(task, original, { signal }) };
    },
    [task],
    { abortable, failureToastOptions: { title: "Couldn't edit the text" } },
  );

  let markdown = `*${progress}*`;
  if (isLoading) {
    // Keep the progress message, also while trying again.
  } else if (error) {
    markdown = `## Couldn't edit the text\n\n${literalMarkdown(error.message)}`;
  } else if (data && data.edited === data.original) {
    markdown = `**No changes needed**\n\n${literalMarkdown(data.original)}`;
  } else if (data) {
    markdown = changesVisible
      ? `![Changes](${diffImage(data.original, data.edited, environment.appearance)})`
      : literalMarkdown(data.edited);
  }

  return (
    <Detail
      navigationTitle={title}
      isLoading={isLoading}
      markdown={markdown}
      actions={
        <ActionPanel>
          {data && !isLoading && !error && (
            <>
              <Action.Paste title="Replace Selection" content={data.edited} />
              <Action.CopyToClipboard title="Copy Result" content={data.edited} />
              <Action
                title={changesVisible ? "Show Result Only" : "Show Changes"}
                icon={Icon.Switch}
                shortcut={{ modifiers: ["cmd"], key: "d" }}
                onAction={() => setChangesVisible(!changesVisible)}
              />
            </>
          )}
          <Action
            title="Try Again"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={revalidate}
          />
          <Action title="Change Model or Reasoning" icon={Icon.Gear} onAction={openExtensionPreferences} />
        </ActionPanel>
      }
    />
  );
}
