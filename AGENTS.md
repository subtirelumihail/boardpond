# Using Boardpond from an AI agent

Boardpond keeps all data locally. To read or change the user's boards, use the `boardpond` command, or its MCP server (`boardpond mcp`). Don't edit the JSON file by hand.

Where to find the command:
- On the PATH, once installed from Settings → Command line & AI agents.
- On a Mac, inside the app at `/Applications/Boardpond.app/Contents/Resources/boardpond`.
- From this repo during development: `pnpm cli:build`, then `node packages/cli/dist/boardpond.mjs …`.

## Rules
- Always pass `--json` and parse the output. Errors print `{"error": "..."}` and exit with code 1.
- Start with `boardpond project list --json` to find project keys. Pass `--project KEY` to every command unless only one project exists.
- Story IDs look like `WEB-12`. They are assigned automatically and never reused.
- `story list --json` is short on purpose: id, title, column, status, type, priority, labels, epic, parent, `subtasks {done, total}`, comment count, due date. No descriptions. Filter it, cap it with `--limit N`, and use `story show` for the one story you work on. `--full` returns every field (much more output).
- Comment on a story with `story comment WEB-12 "text"`. `story show` lists comments, and `story history WEB-12` shows who changed what and when.
- Changes you make are recorded in the story's history under your name. Claude Code and Gemini CLI are recognised on their own; otherwise pass `--as "Agent name"` or set `BOARDPOND_ACTOR`. Through MCP, the client's name is used.
- Columns can be named (`"In Progress"`) or given by type: `backlog`, `todo`, `doing`, `done`.
- Prefer **archiving** (`story archive`) to deleting. Deleting needs `--yes` and can't be undone. Only delete when the user asks.
- Files attached to a story (images, documents) are listed in `story show` under `attachments`, each with a `path` you can read. Attaching files is done in the app.
- Sub tasks are stories with a `parent` (one level deep). `story show` lists their `subtasks`. Deleting a parent keeps its sub tasks.
- It's safe to write while the desktop app is open, even from several processes. Writers take a short lock (`boardpond_data.json.lock`) and merge each other's changes.
- Descriptions are Markdown. Use `--description -` to pipe long text through stdin.
- To reference another story, epic or note in a description, write a link with a `#pb:` address: `[WEB-12](#pb:story/WEB-12)`, `[Payments](#pb:epic/Payments)`, `[Pricing ideas](#pb:note/Pricing%20ideas)`. The app shows these as clickable chips, and that's also how existing references appear in `story show`.
- Labels passed to `--labels` / `--add-labels` are created if they don't exist, so check `label list` first to avoid near-duplicates.
- The desktop app picks up your changes live. You don't need to restart it.

## Working on a story
1. `story show WEB-12 --json`: read the description and the comments.
2. `story move WEB-12 doing --comment "Starting: …"` before you start, so the user sees what you're on. Every move gets a `--comment` saying why, and what was done.
3. Split bigger work into sub tasks (`story add "Step" --parent WEB-12`) and move them as you go.
4. Comment as you go: what you did, what you found, questions. One comment per milestone, not one per command.
5. When finished, update the description with what was done (keep the user's text), then `story move WEB-12 done --comment "Done: what changed, how it was checked"`. If blocked, leave it in progress and say why in a comment.

## Common tasks
```bash
boardpond project list --json
boardpond project show APP --json                         # columns, labels, counts
boardpond story list --project APP --column doing --json   # short; add --limit 20, or --full for every field
boardpond story show APP-3 --json
boardpond story add "Title" --project APP --column todo --type bug --priority high \
  --labels "Backend" --epic "Onboarding" --description "## Context\nWhat happened…"
boardpond story update APP-3 --priority urgent --add-labels Auth --due 2027-01-15
boardpond story add "Write tests" --parent APP-3                # sub task of APP-3 (project comes from the parent)
boardpond story list --parent APP-3 --json                      # sub tasks of APP-3 (--parent none = top-level only)
boardpond story update APP-9 --parent none                      # detach a sub task
boardpond story move APP-3 done
boardpond story comment APP-3 "Fixed the redirect; tests pass"  # - reads stdin
boardpond story history APP-3 --json                           # when, what changed, who (user / which agent)
boardpond story duplicate APP-3 APP-4                     # copies (with sub tasks) right after the originals
boardpond story duplicate APP-3 --to WEB                  # copy into another project (columns/labels/epics matched by name)
boardpond story archive APP-3 APP-4
boardpond epic list --project APP --json                  # includes progress {total, done, percent}
boardpond epic create "Payments" --project APP --due 2027-03-01 --stories APP-5,APP-6
boardpond epic update "Payments" --project APP --add-stories APP-7 --due none
boardpond epic delete "Payments" --project APP --yes      # stories are kept
boardpond column add "Review" --project APP --type doing --position 4
boardpond column archive done --project APP               # archive everything in Done
```

Run `boardpond help` for the full reference.
