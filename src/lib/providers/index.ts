import { chatgpt } from "./chatgpt";
import { claude } from "./claude";
import type { Provider } from "./types";

/** The keys are the part before the colon in the model settings, such as "claude:sonnet". */
export const providers: Record<string, Provider> = { claude, chatgpt };
