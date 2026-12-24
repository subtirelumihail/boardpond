<p align="center">
  <img src="docs/logo.svg" alt="" width="96" height="96">
</p>

<h1 align="center">Boardpond</h1>

<p align="center"><b>Plan. Track. Ship.</b><br>
A local-first project board with notes, for Mac, Windows and Linux, with room for your AI agents.</p>

<p align="center">
  <a href="https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-macOS.dmg">Download for Mac</a> ·
  <a href="https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Windows-setup.exe">Windows</a> ·
  <a href="https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Linux.AppImage">Linux</a> ·
  <a href="#running-it-locally">Build from source</a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/mihailsubtirelu"><img src="https://img.shields.io/badge/Buy%20me%20a%20coffee-ffdd00?style=for-the-badge&logo=buymeacoffee&logoColor=black" alt="Buy me a coffee"></a>
</p>

<p align="center"><img src="docs/screenshot.png" alt="Boardpond: a project's board with To Do, In Progress and Done columns, labels and an epic." width="900"></p>

No accounts and no server. All your data stays on your machine, and you can back it up to a JSON file whenever you like.

## Download

Get the latest version for your computer:

| Platform | Download |
| --- | --- |
| macOS (Apple silicon and Intel) | [Boardpond-macOS.dmg](https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-macOS.dmg) |
| Windows | [Installer (.exe)](https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Windows-setup.exe) · [.msi](https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Windows.msi) |
| Linux | [.AppImage](https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Linux.AppImage) · [.deb](https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Linux.deb) · [.rpm](https://github.com/subtirelumihail/boardpond/releases/latest/download/Boardpond-Linux.rpm) |

## Features

**Projects and stories**
- Keep as many projects as you like and switch between them from the menu at the top of the sidebar.
- Every story gets a short ID based on the project, like `WEB-12`. IDs are never reused.
- Stories can have a type (task, feature, bug, improvement), a priority, labels, a due date and a rich description.
- Break a bigger story into sub tasks and tick them off as you go.
- Attach images and files to a story, or just paste a screenshot.
- Type `@` in any description or note to link to another story, epic or note.

**Planning your work**
- Rank upcoming work in the Backlog, then send it to the board with one click.
- Drag cards between columns on the Board. Rename columns or add your own, like "Review".
- Group related stories into Epics with a deadline and a progress bar.
- Filter by label, priority, type or epic, or just search.
- Select several stories at once to move, label or archive them together.
- Archive finished work instead of deleting it. You can restore it at any time.

**Notes**
- Each project has its own notes, with a full block editor.
- Type `/drawing` to sketch a quick prototype or diagram right inside a note.
- Pin the important ones and export any note as Markdown or PDF.

**Everything else**
- Light and dark themes.
- Back up all your data to a JSON file and import it again.
- Install plugins to add new pages and actions (see [PLUGINS.md](PLUGINS.md)).
- Use it from the terminal or from AI agents like Claude through the built-in CLI and MCP server. Agents comment on what they did, and every story keeps a history of who changed what (you or which agent).
- Comment on stories in Markdown.
- Press `⌘K` (or click Search in the sidebar) to find any story, epic or note, jump anywhere, or create something by just typing its title.
- Handy shortcuts: `N` creates something new, `/` searches, `⌘1`/`⌘2`/`⌘3` switch between Board, Epics and Notes.

<p align="center"><img src="docs/command-palette.gif" alt="The command palette: typing WEB-4 opens that story, typing launch opens the Public launch epic." width="720"></p>

## Running it locally

You'll need:
- [Node.js](https://nodejs.org/) 22 or newer
- [pnpm](https://pnpm.io/installation) 10 or newer (`npm install -g pnpm`)
- For the desktop app only: [Rust](https://rustup.rs/) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS

Then:

```bash
git clone git@github.com:subtirelumihail/boardpond.git
cd boardpond
pnpm install
```

Start the app in your browser:

```bash
pnpm dev             # opens on http://localhost:1420
```

Or run it as a desktop app:

```bash
pnpm desktop         # first run compiles the Rust side, so it takes a few minutes
```

The first time it opens you'll see a sample "Website" project with a few stories, so there's something to click around in.

Other useful commands:

```bash
pnpm build           # static web build in apps/web/dist (host it anywhere)
pnpm desktop:build   # native installer (.app/.dmg on macOS)
pnpm typecheck       # type-check every package
pnpm cli:build       # build the CLI, then run it with: pnpm cli <command>
```

## Support

Boardpond is free. If it saves you time, you can [buy me a coffee](https://buymeacoffee.com/mihailsubtirelu) ☕. It helps keep the app free and updated.

## Command line and AI agents

The desktop app is also the CLI. Started with arguments, it runs the command and exits with no window, so users don't need Node.js or a separate download.

- **Settings → Command line & AI agents → Install command** puts `boardpond` on the PATH:
  - **macOS:** `/usr/local/bin`, after asking for your password once.
  - **Linux:** `~/.local/bin`.
  - **Windows:** adds the app's folder to the user PATH.
- Without installing it, call it by its full path. On Mac: `/Applications/Boardpond.app/Contents/Resources/boardpond`.
- `boardpond mcp` starts an MCP server: `claude mcp add boardpond -- boardpond mcp`.
- The open app reloads within about a second when the CLI changes data.

```bash
boardpond help                   # full reference
boardpond project create "Mobile App" --key APP
boardpond epic create "Onboarding" --project APP --due 2027-02-01
boardpond story add "Build sign-up screen" --project APP --epic Onboarding --labels Frontend --priority high
boardpond story move APP-1 doing
boardpond story list --project APP --json
```

Every change an agent makes shows in the story's **History** under its name, and agents leave a comment each time they move a card:

<p align="center"><img src="docs/agents.gif" alt="An AI agent moves a story to In Progress, comments its plan, adds sub tasks, finishes and comments what it did; the History tab lists each step with who made it." width="720"></p>

Settings → Command line & AI agents has instructions to paste into `CLAUDE.md` / `AGENTS.md`; the MCP server sends the same guide to agents when they connect. See [AGENTS.md](AGENTS.md) for agent rules. Data from the browser version stays in browser storage, so the CLI can't see it.

**How it works:** all CLI logic is TypeScript in `packages/cli`, built on `packages/core`, the same code the app uses. It's bundled to `apps/web/src-tauri/cli/boardpond.js` and compiled into the executable. `src-tauri/src/cli.rs` runs it on QuickJS (`rquickjs`, about 1 MB) and gives it files, stdin/stdout and environment variables. During development, `pnpm cli:build && pnpm cli <command>` runs the same code on Node.js.

## Plugins

Plugins add things Boardpond doesn't do on its own, like syncing or sharing, without making the app heavier for everyone else. They run inside the app, can add a page to the sidebar, a button above Settings, items to a story's menu and a badge next to a project. Each plugin keeps its own settings on your computer.

Official plugins:

- **[GitHub Sync](https://github.com/subtirelumihail/boardpond-plugin-github-sync)**: work on a project with your team through a private GitHub repo.
  - Each story is a GitHub issue with the same number (`WEB-12` is issue `#12`), and epics are milestones.
  - Notes and the board layout are saved in the repo, with history.
  - Teammates who don't use Boardpond can work from github.com, and their changes show up on your board.
  - Nothing happens behind your back: press **Sync** to send your changes and get everyone else's.
- **[Google Drive Sync](https://github.com/subtirelumihail/boardpond-plugin-google-sync)**: keep your boards in your own Google Drive and use them on more than one computer.
  - Data goes to a hidden app folder in your Drive. The plugin can't see any of your other files.
  - It can sync on its own a few seconds after you change something. If two computers changed the board, it asks which one to keep.
- **[S3 Sync](https://github.com/subtirelumihail/boardpond-plugin-s3-sync)**: keep your boards in your own S3 bucket. It works with AWS S3, Cloudflare R2, Backblaze B2, MinIO and other S3-compatible storage.
  - Sync automatically after each change, or only when you press **Sync** in the sidebar.
  - Your keys stay on your computer, and every request is signed with them.
  - Like Google Drive Sync, it asks which version to keep if two computers changed the board.

They all talk to GitHub, Google or your bucket directly from your computer. There's no Boardpond server in between.

To install a plugin, open **Plugins** in the app and paste its repo, like `subtirelumihail/boardpond-plugin-github-sync`.

To write your own, start from the [plugin template](https://github.com/subtirelumihail/boardpond-plugin-template). A plugin is a folder or GitHub repo with a `boardpond-plugin.json` manifest and one bundled ES module that exports `activate(ctx)`. [PLUGINS.md](PLUGINS.md) covers the whole API.

## Where data lives

| Platform | Storage |
| --- | --- |
| Desktop | `~/Library/Application Support/app.boardpond.desktop/boardpond_data.json` (macOS). It is written atomically. Plugins: `boardpond_plugins.json`, and `boardpond_plugin-data_<id>.json` for each plugin's settings. |
| Web | The browser's IndexedDB, with persistent storage requested |

## License

Boardpond is open source under the [MIT License](LICENSE).
