# Changelog

All notable changes to Boardpond are listed here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

Add new entries under **Unreleased** as you go. `pnpm release <version>` moves them into a new version section, and the release on GitHub uses that section as its notes.

## [Unreleased]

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

[Unreleased]: https://github.com/subtirelumihail/boardpond/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/subtirelumihail/boardpond/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/subtirelumihail/boardpond/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/subtirelumihail/boardpond/releases/tag/v0.1.0
