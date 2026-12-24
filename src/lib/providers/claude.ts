import type { Provider } from "./types";

export const claude: Provider = {
  name: "Claude",
  command: "claude",
  pathPreference: "claudePath",
  signIn: "claude",
  apiKeys: ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"],
  env: {
    // Otherwise "@/path/to/file" in the text makes it read that file and send it along.
    CLAUDE_CODE_DISABLE_ATTACHMENTS: "1",
    // Skip the lookups before a request and the telemetry after it, which take longer than a short edit.
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    // The default of 10 keeps retrying for minutes without a connection.
    CLAUDE_CODE_MAX_RETRIES: "2",
  },

  args({ model, effort, system, webSearch }) {
    const tools = webSearch ? "WebSearch" : "";
    return [
      ...["-p", "--output-format", "stream-json", "--include-partial-messages", "--verbose"],
      ...(model ? ["--model", model] : []),
      ...["--effort", effort, "--system-prompt", system, "--tools", tools],
      ...(tools ? ["--allowedTools", tools] : []),
      // No settings, MCP servers or saved session.
      ...["--setting-sources", "", "--strict-mcp-config", "--no-session-persistence"],
    ];
  },

  parse(line) {
    if (line.type === "result") return line.is_error ? { error: line.result } : { replace: line.result };
    if (line.type !== "stream_event") return undefined;
    // Each message starts over, so "Let me search" doesn't stay above the answer.
    if (line.event.type === "message_start") return { replace: "" };
    if (line.event.delta?.type === "text_delta") return { append: line.event.delta.text };
    return undefined;
  },
};
