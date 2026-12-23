import type { Provider } from "./types";

// Codex is a coding agent. These are the parts that act on the computer or slow down a plain answer.
const DISABLED = [
  ...["shell_tool", "unified_exec", "view_image", "image_generation", "browser_use", "computer_use"],
  ...["apps", "plugins", "hooks", "goals", "tool_suggest"],
];

export const chatgpt: Provider = {
  name: "ChatGPT",
  command: "codex",
  pathPreference: "codexPath",
  signIn: "codex login",
  apiKeys: ["OPENAI_API_KEY", "CODEX_API_KEY"],

  /** Codex only knows full names, such as "gpt-6.2-sol", so find the newest version of "sol". */
  async resolveModel(name, run) {
    try {
      const { models } = JSON.parse(await run(["debug", "models"])) as {
        models: { slug: string; visibility: string }[];
      };
      const versions = models
        .filter(({ slug, visibility }) => visibility === "list" && slug.startsWith("gpt-") && slug.endsWith(`-${name}`))
        .map(({ slug }) => slug)
        .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
      return versions[0] ?? "";
    } catch {
      return ""; // Codex then uses its own default model.
    }
  },

  args({ model, effort, systemFile, webSearch }) {
    return [
      ...["exec", "--json", "--color", "never"],
      ...(model ? ["--model", model] : []),
      ...["--effort", effort, "--config", `model_instructions_file=${JSON.stringify(systemFile)}`],
      ...["--web-search", webSearch ? "live" : "disabled", "--sandbox", "read-only", "--no-subagents"],
      ...DISABLED.flatMap((feature) => ["--disable", feature]),
      // No settings, rules or saved session.
      ...["--ignore-user-config", "--ignore-rules", "--ephemeral", "--skip-git-repo-check", "-"],
    ];
  },

  parse(line) {
    if (line.type === "item.completed" && line.item.type === "agent_message") return { replace: line.item.text };
    if (line.type === "turn.failed") return { error: readable(line.error.message) };
    return undefined;
  },
};

/** API errors arrive as JSON inside the message. */
function readable(message: string): string {
  try {
    return JSON.parse(message).error.message ?? message;
  } catch {
    return message;
  }
}
