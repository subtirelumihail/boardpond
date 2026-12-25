# Changelog

All notable changes to Boardpond are listed here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

Add new entries under **Unreleased** as you go. `pnpm release <version>` moves them into a new version section, and the release on GitHub uses that section as its notes.

## [Unreleased]

## [0.4.0] - 2026-12-25

### Added
- Settings shows how to connect Boardpond's MCP server to each AI tool: Claude Code, Codex, Cursor, Gemini CLI, VS Code, Windsurf, Claude Desktop, or any other, each with a Copy button.
- The agent instructions in Settings are longer (finding work, writing stories, sub tasks, attachments), with Expand and Copy buttons. AI tools connected over MCP get the same text.

### Fixed
- Pasting formatted text (from a web page or a document) into notes and descriptions keeps bold, italic, links and lists.
- Images and files can be dropped into notes and story or epic descriptions.
- A file dropped anywhere else no longer opens over the app.

## [0.3.1] - 2026-12-24

### Fixed
- Saving no longer drops data this version doesn't know about. Before, an older app or command line opened alongside a newer one could wipe newer fields (this is how 0.2.0 lost the comments and history written by 0.3.0).

## [0.3.0] - 2026-12-24

### Added
- **Comments on stories**, in Markdown, under a new Activity section in the story panel. Edit or delete your own; ⌘/Ctrl+Enter sends.
- **Story history**: every change is recorded with when it happened, what changed (status, title, priority, labels, epic, parent, due date, attachments, description) and who made it: you, an AI agent by name (Claude Code, Cursor, Codex…), the command line or a plugin.
- **Track your AI agents**: agents working through the CLI or MCP server show under their own name. The MCP server now gives agents a guide on how to work: move a card to In Progress before starting, comment on every move with why and what was done, split bigger work into sub tasks, update the description when finished. Settings → Command line & AI agents has the same guide to paste into `CLAUDE.md` / `AGENTS.md`.
- CLI: `story comment`, `story comments`, `story history`, `--comment` on `story move` and `story update`, and `--as "Name"` (or `BOARDPOND_ACTOR`) to say who is making changes. MCP: `add_comment`, `get_story_history`; `move_story` asks for a comment.
- `story list --limit N` and MCP `limit`.
- Collapse board columns into a narrow strip (the button in each column header, or the column menu). A collapsed column opens while you drag a card over it and closes again after the drop.
- Hide the list beside Notes and Epics to give the page more room. The collapsed rail still shows every note or epic (its first letter, in the epic's colour) and a New button.
- Plugins can add fields to a story's details (`ctx.ui.setStoryFields`). The GitHub Sync plugin uses it to link each story to its issue.

### Changed
- **`story list --json` and the MCP `list_stories` tool return a short item per story** (id, title, column, status, type, priority, labels, epic, parent, sub task progress, comment count, due date) to save agent context. Scripts that read descriptions or attachments from the list need `--full` (MCP `full: true`). `story show` is unchanged.
- MCP answers are compact JSON.
- Inline `code` is highlighted in descriptions, notes and comments.

## [0.2.0] - 2026-12-22

### Added
- An About page (sidebar, under Settings) with the app version, a Check for updates button, the developer, useful links and a Buy me a coffee button.

## [0.1.1] - 2026-12-22

### Fixed
- Links in notes and descriptions open in your web browser (or mail app for `mailto:` links), instead of doing nothing in the desktop app or replacing the app window.
- The Mac app is signed and notarized. The command line helper moved to `Boardpond.app/Contents/Resources/boardpond` (it was in `Contents/Helpers`, which stopped the app from being signed). If you installed the `boardpond` command before, install it again from Settings.

## [0.1.0] - 2026-12-22

The first public release.

### Added
- Projects with their own board, backlog, list, epics, labels and notes, switched from the top of the sidebar.
- Stories with short IDs (`WEB-12`), type, priority, labels, epic, due date, rich description, sub tasks and attachments.
- A default story type per project, set in Project settings.
- Board with columns you can rename, reorder and add, a ranked backlog, and an archive with restore.
- Epics with a deadline and progress bar.
- Filters, search, multi-select and right-click menus on stories.
- Command palette (`⌘K` / `Ctrl+K`): search stories by title or ID, epics and notes, jump anywhere, run commands, and create a story, epic or note by typing its title.
- Notes with a block editor, pinning, and export to Markdown and PDF.
- Drawings in notes (`/drawing`): pen, shapes, arrows, text and eraser, for quick prototypes and diagrams.
- `@` references between stories, epics and notes.
- Plugins, installed from a folder, from GitHub or from the Community list.
- A `boardpond` command line and MCP server for scripts and AI agents.
- Light, dark and system themes, and JSON backup and import.

[Unreleased]: https://github.com/subtirelumihail/boardpond/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/subtirelumihail/boardpond/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/subtirelumihail/boardpond/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/subtirelumihail/boardpond/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/subtirelumihail/boardpond/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/subtirelumihail/boardpond/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/subtirelumihail/boardpond/releases/tag/v0.1.0
