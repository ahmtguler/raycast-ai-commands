import { Preview } from "./lib/preview";

export default function Command() {
  return <Preview task="grammar" title="Fix Grammar" progress="Fixing grammar…" showChanges />;
}
