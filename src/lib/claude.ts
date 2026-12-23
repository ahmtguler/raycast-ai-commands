import { environment, getPreferenceValues } from "@raycast/api";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { PROMPTS, type Task } from "./prompts";

const TIMEOUT_MS = 120_000;

type Settings = Record<`${Task}Model` | `${Task}Effort` | "claudePath", string>;

export async function rewrite(task: Task, text: string, signal?: AbortSignal): Promise<string> {
  const settings = getPreferenceValues<Settings>();
  const args = [
    "-p",
    "--model",
    settings[`${task}Model`],
    "--effort",
    settings[`${task}Effort`],
    "--system-prompt",
    PROMPTS[task],
  ];
  // A plain text-in, text-out call: no tools, settings, MCP servers or saved session.
  args.push("--tools", "", "--setting-sources", "", "--strict-mcp-config", "--no-session-persistence");

  const output = await run(
    settings.claudePath.trim().replace(/^~(?=\/)/, homedir()),
    args,
    `<text>\n${text}\n</text>`,
    signal,
  );
  const edited = output
    .trim()
    .replace(/^<text>/, "")
    .replace(/<\/text>$/, "")
    .trim();
  if (!edited) throw new Error("Claude returned no text");
  // A correction stays close to the original length. Anything far longer is a reply, not an edit.
  if (edited.length > text.length * 2 + 40) throw new Error("Claude replied instead of editing the text");

  // Keep the whitespace around the selection, so replacing it doesn't join lines or words.
  const before = text.match(/^\s*/)?.[0] ?? "";
  const after = text.match(/\s*$/)?.[0] ?? "";
  return before + edited + after;
}

function run(command: string, args: string[], input: string, signal?: AbortSignal): Promise<string> {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: homedir(), USER: userInfo().username };
  // With an API key set, Claude Code would bill the key instead of the subscription.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  mkdirSync(environment.supportPath, { recursive: true });

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, cwd: environment.supportPath, signal, timeout: TIMEOUT_MS });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
    child.on("error", (error: NodeJS.ErrnoException) =>
      reject(
        error.code === "ENOENT"
          ? new Error(`Claude Code not found at ${command}. Check the extension settings.`)
          : error,
      ),
    );
    child.on("close", (code, killedBy) => {
      if (code === 0) resolve(stdout);
      else if (killedBy) reject(new Error("Claude took too long and was stopped"));
      else reject(new Error(stderr.trim() || stdout.trim() || `Claude Code exited with code ${code}`));
    });
    child.stdin.on("error", () => {}); // The close handler reports why the process ended early.
    child.stdin.end(input);
  });
}
