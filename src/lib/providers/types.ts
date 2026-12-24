export interface ProviderRequest {
  /** Model name for the CLI. Empty means the CLI's own default. */
  model: string;
  effort: string;
  /** Instructions for the model, as text and as a file, for CLIs that only accept a path. */
  system: string;
  systemFile: string;
  webSearch: boolean;
}

/** What one line of output means: more text, the whole text so far, or a failure. */
export interface ProviderEvent {
  append?: string;
  replace?: string;
  error?: string;
}

/** An AI service reached through its command line tool, which holds the user's sign-in. */
export interface Provider {
  name: string;
  command: string;
  pathPreference: "claudePath" | "codexPath";
  signIn: string;
  /** API keys that would be billed instead of the user's plan. */
  apiKeys: string[];
  /** Extra environment variables for the command line tool. */
  env?: Record<string, string>;
  /** Turn a name from the settings, such as "sol", into one the CLI accepts, when it has no short names itself. */
  resolveModel?(name: string, run: (args: string[]) => Promise<string>): Promise<string>;
  args(request: ProviderRequest): string[];
  /** Read one JSON line of output. The prompt itself is sent through stdin. */
  parse(line: any): ProviderEvent | undefined; // eslint-disable-line @typescript-eslint/no-explicit-any
}
