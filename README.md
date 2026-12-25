# Relay AI

Quick answers, grammar fixes and better writing in any Mac app, using the AI plan
you already pay for. No API key and no extra subscription.

| Command | What it does |
| --- | --- |
| Quick AI | A quick chat in Raycast with web search: type, press Return, keep typing to reply. ⌘Return includes the selected text or, with nothing typed, shows the answer at full width. ⌘J continues in the Claude app |
| Quick Fix | Fixes the whole text field, or the selection if there is one |
| Fix Grammar | Fixes the selected text and replaces it |
| Fix Grammar with Preview | Shows the changes in red and green first |
| Edit with Instruction | Does what you type to the selected text, such as "make shorter" or "translate to Turkish" |
| Improve Writing | Rewrites the selected text and replaces it |
| Improve Writing with Preview | Shows the new text first (⌘D shows the changes) |

## Setup

Each AI service is reached through its own command line tool, which keeps your
sign-in. Set up the ones you want to use:

| Service | Install | Sign in |
| --- | --- | --- |
| Claude | [Claude Code](https://code.claude.com/docs) | run `claude` |
| ChatGPT | [Codex CLI](https://developers.openai.com/codex/cli) | run `codex login` |

Then pick a model for each job in the extension's settings. You can mix services,
such as one for quick fixes and another for questions. If a tool isn't found
automatically, set its path there too.

Model names have no versions: Claude Code picks the version for its models, and for
ChatGPT the newest one Codex lists is used.

### Shortcuts

- **Quick AI:** assign a hotkey, or run **Add to Fallbacks** on it from Raycast's
  Action Panel to send anything you type in Raycast straight to it.
- **Quick Fix:** double right Shift works well. Raycast's own Quick Fix uses it by
  default, so remove it there first. The command presses ⌘A for you, so macOS may
  ask to let Raycast control System Events.
- **Your own commands:** select Edit with Instruction in Raycast, type an instruction,
  press ⌘K, choose **Configure Deeplink…** and then **Create Quicklink**. Give the
  quicklink a name and a hotkey, and it works like a command of its own.

## Good to know

- Quick Fix uses the Fix Grammar model, and Edit with Instruction the Improve
  Writing model.
- To ask about text you are only reading, use ⌘Return in Quick AI. The other commands
  replace the text. A chat that includes selected text doesn't search the web.
- Results are pasted as plain text, so bold text and links in the replaced part
  are lost.
- If you switch apps, type or click elsewhere while a command runs, the result is
  copied instead of pasted.
- Your text is sent to the service you choose and counts toward that plan's usage
  limits. API keys in your environment are ignored.

## Development

```sh
npm install
npm run dev
```

Stop it with Ctrl+C once it has built; the extension stays in Raycast. Run
`npm run lint` and `npm run build` before committing.

To add a service, describe its command line tool in a new file in
`src/lib/providers`, list it in `index.ts` there, and add its models to the
settings in `package.json`. Prompts are in `src/lib/prompts.ts`.
