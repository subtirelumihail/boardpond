/**
 * The API a plugin receives in `activate(ctx)`.
 *
 * Plugins run inside the app with FULL access: they can read and change every project,
 * story, epic and note (through `ctx.app.store`), drive the UI, store their own settings,
 * and talk to the network. Only install plugins you trust.
 *
 * This file is copied (with the core data types) into the plugin template as
 * `boardpond.d.ts`, so keep it free of imports other than types from core.
 */
import type { AppState, PluginManifest } from '@boardpond/core';

/** Minimal zustand-style store: read, change, and listen. */
export interface ReadableStore<T> {
  getState(): T;
  setState(partial: Partial<T> | ((s: T) => Partial<T>)): void;
  subscribe(listener: (state: T, prev: T) => void): () => void;
}

export type Disposable = () => void;

export interface PluginViewProps {
  /** Id of the project open in the app, if any. */
  activeProjectId: string | null;
}

export interface PluginView {
  /** Unique within the plugin. */
  id: string;
  title: string;
  /** Emoji or short text shown with the view (defaults to the plugin icon). */
  icon?: string;
  /**
   * Render into `el` (plain DOM: use any framework you bundle, or none).
   * Return a function to clean up when the view is closed.
   */
  mount(el: HTMLElement, props: PluginViewProps): void | Disposable;
}

export interface StoryMenuItem {
  id: string;
  label: string;
  /** Called with the internal ids of the stories the menu acts on (the selection, or one story). */
  run(storyIds: string[]): void | Promise<void>;
}

export interface PluginStorage {
  get<T = unknown>(key: string): T | undefined;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  /** Everything this plugin stored. */
  all(): Record<string, unknown>;
}

export interface OAuthLoopback {
  /** e.g. http://127.0.0.1:53682 — register it (or http://127.0.0.1) as the redirect URI. */
  redirectUri: string;
  /** Wait for the browser to be sent back to redirectUri; resolves with the query parameters. */
  wait(timeoutSeconds?: number): Promise<Record<string, string>>;
  /** Stop listening without waiting. */
  cancel(): void;
}

export interface HostAPI {
  platform: 'desktop' | 'web';
  appVersion: string;
  /** Open a URL in the system browser (desktop) or a new tab (web). */
  openExternal(url: string): Promise<void>;
  /**
   * Desktop only: listen on a random localhost port for an OAuth redirect
   * ("loopback" flow, as recommended by Google, GitHub, Microsoft for desktop apps).
   */
  oauthLoopback(): Promise<OAuthLoopback>;
}

/** What a sync button shows. Push a new one with `SyncButton.update` whenever it changes. */
export interface SyncButtonState {
  /** Hide the button (e.g. not signed in, nothing linked). */
  hidden?: boolean;
  /** A sync is running: spinner, not clickable. */
  busy?: boolean;
  /** Changes made here that haven't been sent yet. */
  outgoing: number;
  /** Changes waiting on the other side (0 if unknown). */
  incoming: number;
  /** When the last sync finished (ms since epoch), or null. */
  lastSync: number | null;
  /** The last sync failed with this message. The button stays clickable, to retry. */
  error?: string | null;
  /** Extra lines for the tooltip, e.g. one per project. */
  details?: string[];
}

export interface SyncButtonSpec {
  /** Short name shown in the tooltip, e.g. "GitHub". */
  label: string;
  /** Called when the user presses the button (only while there's something to sync, or after an error). */
  onSync(): void | Promise<void>;
}

export interface SyncButton {
  update(state: SyncButtonState): void;
  /** Remove the button (also happens when the plugin is turned off). */
  dispose(): void;
}

/** A small icon shown next to a project's name (in the project switcher and its list). */
export interface ProjectBadge {
  projectId: string;
  /** One of the app's built-in icons. */
  icon: 'github' | 'cloud' | 'link';
  /** Tooltip, e.g. "Synced with GitHub · alice/web". */
  title: string;
}

/** An extra field a plugin shows in a story's details, e.g. "GitHub: #12" linking to the issue. */
export interface StoryField {
  storyId: string;
  /** Field name, shown on the left like Status or Priority. */
  label: string;
  /** The value, e.g. "#12". */
  text: string;
  /** Makes the value a link, opened in the browser. */
  url?: string;
  /** One of the app's built-in icons. */
  icon?: 'github' | 'cloud' | 'link';
}

export interface UiAPI {
  registerView(view: PluginView): Disposable;
  registerStoryMenuItem(item: StoryMenuItem): Disposable;
  /**
   * A Sync button in the sidebar, above Settings. It is enabled only when `outgoing` or `incoming` is above 0
   * (or after an error), and shows when the last sync finished. Starts hidden until the first `update`.
   */
  registerSyncButton(spec: SyncButtonSpec): SyncButton;
  /** Replace this plugin's project badges (pass [] to clear them). Cleared when the plugin is turned off. */
  setProjectBadges(badges: ProjectBadge[]): void;
  /**
   * Replace this plugin's extra story fields (pass [] to clear them). They show in the story's details, under
   * the built-in fields. Cleared when the plugin is turned off. (Boardpond 0.3+)
   */
  setStoryFields(fields: StoryField[]): void;
  /** Switch the app to one of this plugin's views. */
  showView(viewId: string): void;
  openStory(storyId: string): void;
  toast(text: string, tone?: 'info' | 'error'): void;
  confirm(opts: { title: string; message: string; confirmLabel?: string; danger?: boolean }): Promise<boolean>;
}

/** Convert between the app's rich text (editor blocks, used by notes) and Markdown. */
export interface MarkdownAPI {
  /** Markdown for editor blocks (a note's `content`, a description's `blocks`). Lossy for colours/underline. */
  fromBlocks(blocks: unknown[]): string;
  /** Editor blocks for Markdown. */
  toBlocks(markdown: string): unknown[];
}

/** The bytes of story attachments (a story's `attachments` list only describes them). */
export interface AttachmentsAPI {
  /** The file of attachment `id`, or null if it isn't on this computer. */
  get(id: string, type?: string): Promise<Blob | null>;
  /** Store the file of attachment `id` (then list it in a story's `attachments`). */
  put(id: string, data: Blob): Promise<void>;
}

export interface PluginContext {
  manifest: PluginManifest;
  apiVersion: number;
  /**
   * Full access to the app's data store: `ctx.app.store.getState().data` is every project,
   * story, epic and note; the same object has all actions (createStory, updateStory,
   * moveStory, archiveStories, createEpic, replaceData, …). Changes are saved automatically.
   */
  app: {
    store: ReadableStore<AppState>;
    /** UI state (current view, open story, filters, selection). Changing it is allowed but unsupported. */
    ui: ReadableStore<Record<string, unknown>>;
    /** Helpers from @boardpond/core (storyKey, sortByOrder, epicProgress, …). */
    core: Record<string, unknown>;
  };
  ui: UiAPI;
  markdown: MarkdownAPI;
  attachments: AttachmentsAPI;
  storage: PluginStorage;
  host: HostAPI;
  /** Register clean-up that runs when the plugin is disabled, updated or removed. */
  onDispose(fn: Disposable): void;
  log(...args: unknown[]): void;
}

/** What the plugin's `main` module exports. */
export interface PluginModule {
  activate(ctx: PluginContext): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}
