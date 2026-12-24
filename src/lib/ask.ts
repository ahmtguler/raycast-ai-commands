import { environment, getPreferenceValues } from "@raycast/api";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import { providers } from "./providers";
import type { Provider } from "./providers/types";

const TIMEOUT_MS = 180_000;
const LOOKUP_TIMEOUT_MS = 5_000;
// Raycast doesn't load the shell profile, so tools installed by these are not on its PATH.
const FOLDERS = [
  ...[".local/bin", ".bun/bin", ".npm-global/bin", ".volta/bin"].map((folder) => join(homedir(), folder)),
  ...["/opt/homebrew/bin", "/usr/local/bin"],
];

export interface Question {
  /** Provider and model, such as "claude:sonnet". */
  model: string;
  effort: string;
  system: string;
  prompt: string;
  webSearch?: boolean;
}

interface Options {
  signal?: AbortSignal;
  /** Called with the whole answer so far, while it is being written. */
  onText?: (text: string) => void;
}

export async function ask(question: Question, { signal, onText }: Options = {}): Promise<string> {
  const [id, name] = question.model.split(":");
  const provider = providers[id];
  if (!provider) throw new Error(`Unknown model "${question.model}". Choose another in the extension settings.`);

  const command = findCommand(provider);
  const { system, effort, webSearch = false } = question;
  const systemFile = saveSystem(system);
  const env = environmentFor(provider, command);
  const run = async (args: string[]) => {
    const options = { cwd: environment.supportPath, env, signal, timeout: LOOKUP_TIMEOUT_MS, maxBuffer: 20_000_000 };
    return (await promisify(execFile)(command, args, options)).stdout;
  };
  const model = provider.resolveModel ? await provider.resolveModel(name, run) : name;
  const args = provider.args({ model, effort, system, systemFile, webSearch });

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: environment.supportPath,
      env,
      signal,
      timeout: TIMEOUT_MS,
    });
    let answer = "";
    let failure = "";
    let stderr = "";

    createInterface({ input: child.stdout }).on("line", (line) => {
      const event = parseLine(provider, line);
      if (event?.error !== undefined) failure = event.error;
      if (event?.replace !== undefined) answer = event.replace;
      if (event?.append) answer += event.append;
      if (answer && (event?.append || event?.replace)) onText?.(answer);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code, killedBy) => {
      if (killedBy) reject(new Error(`${provider.name} took too long and was stopped`));
      else if (failure || code !== 0) reject(new Error(explain(provider, failure || stderr.trim(), code)));
      else if (!answer.trim()) reject(new Error(`${provider.name} returned no text`));
      else resolve(answer.trim());
    });
    child.stdin.on("error", () => {}); // The close handler reports why the process ended early.
    child.stdin.end(question.prompt);
  });
}

function parseLine(provider: Provider, line: string) {
  try {
    return provider.parse(JSON.parse(line));
  } catch {
    return undefined; // Not every line has to be an event.
  }
}

function explain(provider: Provider, message: string, code: number | null): string {
  if (/not logged in|\/login|authenticat/i.test(message)) {
    return `Not signed in to ${provider.name}. Run "${provider.signIn}" in a terminal and sign in.`;
  }
  return message || `${provider.command} exited with code ${code}`;
}

function findCommand(provider: Provider): string {
  const setting = getPreferenceValues<Record<string, string | undefined>>()[provider.pathPreference]?.trim();
  const candidates = setting
    ? [setting.replace(/^~(?=\/)/, homedir())]
    : FOLDERS.map((folder) => join(folder, provider.command));
  const command = candidates.find((path) => existsSync(path));
  if (!command) {
    const where = setting ? ` at ${setting}` : "";
    throw new Error(`"${provider.command}" not found${where}. Install it, or set its path in the extension settings.`);
  }
  return command;
}

function environmentFor(provider: Provider, command: string): NodeJS.ProcessEnv {
  const path = [dirname(command), ...FOLDERS, process.env.PATH ?? "/usr/bin:/bin"].join(delimiter);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: homedir(),
    USER: userInfo().username,
    PATH: path,
    ...provider.env,
  };
  for (const key of provider.apiKeys) delete env[key];
  return env;
}

function saveSystem(system: string): string {
  mkdirSync(environment.supportPath, { recursive: true });
  const name = createHash("sha256").update(system).digest("hex").slice(0, 16);
  const file = join(environment.supportPath, `instructions-${name}.md`);
  if (!existsSync(file)) writeFileSync(file, system);
  return file;
}
