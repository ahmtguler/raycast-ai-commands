# AI Commands

A Raycast extension that fixes grammar and improves writing in any Mac app. It
runs through [Claude Code](https://code.claude.com/docs), so it uses the Claude
plan you already have. No API key is needed.

| Command | What it does |
| --- | --- |
| Quick Fix | Fixes the whole text field, or the selection if there is one |
| Fix Grammar | Fixes the selected text and replaces it |
| Fix Grammar with Preview | Shows the changes in red and green first |
| Improve Writing | Rewrites the selected text and replaces it |
| Improve Writing with Preview | Shows the new text first (⌘D shows the changes) |

## Setup

1. Install Claude Code and sign in by running `claude` once in a terminal.
2. If `claude` is not at `~/.local/bin/claude`, set its path in the extension's
   settings. `which claude` prints it.
3. Assign hotkeys to the commands you use. Double right Shift suits Quick Fix, but
   Raycast's own Quick Fix uses it by default, so remove it there first.

Quick Fix presses ⌘A for you, so macOS may ask to let Raycast control System
Events the first time.

## Good to know

- Fix Grammar and Improve Writing have their own model and reasoning settings.
  Quick Fix uses the Fix Grammar ones.
- Results are pasted as plain text, so bold text and links in the replaced part
  are lost.
- If you switch apps or, with Quick Fix, edit the field while it runs, the result
  is copied instead of pasted.
- Your text is sent to Anthropic through Claude Code and counts toward your plan's
  usage limits. `ANTHROPIC_API_KEY` is ignored.

## Development

```sh
npm install
npm run dev
```

Stop it with Ctrl+C once it has built; the extension stays in Raycast. Run
`npm run lint` and `npm run build` before committing.

Prompts are in `src/lib/prompts.ts`. Everything specific to Claude is in
`src/lib/claude.ts` and the settings in `package.json`.
