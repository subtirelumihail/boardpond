# Boardpond plugins

Plugins extend Boardpond with new screens, story actions and integrations (sync, imports, reports…). They work the way VS Code / Obsidian plugins do: anyone can write one, install it from a folder or GitHub, and share it through a public GitHub repo.

> ⚠️ **Plugins have full access.** They run inside the app and can read, change and delete every project, story, epic and note, and send data over the network. Boardpond asks before installing a new plugin. Only install plugins you trust.

## For users

**Sidebar → Plugins**

| | |
| --- | --- |
| **Install from folder…** | Pick a plugin folder on this computer (it contains `boardpond-plugin.json`). On desktop the path is remembered, and **↻** reloads it after a rebuild. |
| **GitHub** | Type `owner/repo`, `owner/repo@v1.2.0` or a GitHub URL. Without a version you get the latest release tag, or the default branch if there are no releases. |
| **Community** tab | Lists public GitHub repos with the topic **`boardpond-plugin`**, most starred first. They are **not reviewed**. |
| Installed list | Turn plugins on/off, remove them (their settings are deleted too), check for updates (GitHub plugins), and see errors. |

Click a plugin in the **Plugins** list to open its page (its view). A plugin with several views shows them as tabs there. Plugin actions appear in the story right-click menu.

## For plugin authors

Start from the [plugin template](https://github.com/subtirelumihail/boardpond-plugin-template). Its README is the full guide. The essentials:

```
my-plugin/
  boardpond-plugin.json   ← manifest (required, at the root)
  dist/plugin.js             ← "main": ONE bundled ES module (no bare imports)
  src/main.ts                ← your source
  types/boardpond.d.ts    ← API types (generated, see below)
```

```jsonc
// boardpond-plugin.json
{ "id": "my-plugin", "name": "My Plugin", "version": "0.1.0", "main": "dist/plugin.js", "apiVersion": 1,
  "description": "…", "author": "…", "homepage": "…", "icon": "🧩" }
```

```ts
// src/main.ts
import type { PluginContext } from '../types/boardpond';

export function activate(ctx: PluginContext) {
  ctx.ui.registerView({ id: 'main', title: 'My Plugin', mount(el) { el.textContent = 'Hello'; } });
  ctx.ui.registerStoryMenuItem({ id: 'x', label: 'Do something', run: (ids) => ctx.ui.toast(`${ids.length} stories`) });
  const { data, createStory } = ctx.app.store.getState(); // all data + all actions
}
export function deactivate() {}
```

**API v1 (`PluginContext`):** `app.store` (data + every action, `subscribe`), `app.ui`, `app.core`, `ui.registerView`, `ui.registerStoryMenuItem`, `ui.registerSyncButton` (a Sync button above Settings, enabled only when `outgoing`/`incoming` > 0; shows last synced), `ui.setProjectBadges` (an icon such as GitHub next to a project's name), `ui.setStoryFields` (extra fields in a story's details, such as a link to its GitHub issue), `ui.toast`, `ui.confirm`, `ui.openStory`, `ui.showView`, `storage.get/set/delete/all`, `host.openExternal`, `host.oauthLoopback` (desktop), `markdown.fromBlocks/toBlocks` (note content ↔ Markdown), `attachments.get/put` (the files of story attachments), `onDispose`, `log`. The source of truth is [`apps/web/src/plugins/api.ts`](apps/web/src/plugins/api.ts).

**Rules**
- `id`: 2–64 chars from `a-z 0-9 . - _`. Keep it stable forever.
- `version`: semver. Bump it for every release, since updates are detected by comparing versions.
- `main`: a single bundled ES module inside the folder that exports `activate`.
- `apiVersion: 1`. The app refuses plugins that need a newer API.
- To publish: a public GitHub repo with the `boardpond-plugin` topic, **with `dist/` committed**, tagged `vX.Y.Z` (the template's workflows check all of this).

**Updating the types** after changing the API: `pnpm plugin:types` writes `dist/plugin-types/boardpond.d.ts`. Copy it into the template/plugins. Bump `PLUGIN_API_VERSION` in `packages/core/src/plugins.ts` only for breaking changes.

## How it works (in this repo)

| File | Role |
| --- | --- |
| `packages/core/src/plugins.ts` | Manifest types, `validateManifest`, version compare, GitHub ref parsing, constants |
| `apps/web/src/plugins/api.ts` | The `PluginContext` API given to plugins |
| `apps/web/src/plugins/host.ts` | Registry (saved through platform storage), loading code with `import()` from a Blob URL, activate/deactivate, registrations, per-plugin storage |
| `apps/web/src/plugins/install.ts` | Install from folder (desktop: Rust command; browser: `webkitdirectory`), from GitHub (`raw.githubusercontent.com`), community search, update checks |
| `apps/web/src/components/plugins/PluginsView.tsx` | Plugins page and the host for plugin views |
| `apps/web/src-tauri/src/plugins.rs` | `plugin_read_folder`, `open_external`, and the loopback OAuth listener (`oauth_listen` / `oauth_wait` / `oauth_cancel`) |
| `scripts/build-plugin-types.mjs` | Generates the standalone `boardpond.d.ts` for authors |

Plugins are stored with their code, so they load offline. They aren't sandboxed, by design (the "full access" requirement in PB-12). A future version could add an opt-in permission list in the manifest.
