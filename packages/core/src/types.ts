/**
 * Domain types. This package is platform-agnostic (no DOM, no React-DOM),
 * so it can be shared by the web/desktop app and a future React Native app.
 */

export type ColumnKind = 'backlog' | 'todo' | 'doing' | 'done';

export type ColumnSortBy = 'manual' | 'priority' | 'due' | 'created' | 'updated' | 'title' | 'number' | 'type';

/** How a column orders its stories. 'manual' (or none) = the order you drag them into. */
export interface ColumnSort {
  by: ColumnSortBy;
  /** Opposite of the natural direction (e.g. lowest priority first). */
  reverse?: boolean;
}

export interface Column {
  id: string;
  name: string;
  kind: ColumnKind;
  sort?: ColumnSort | null;
  /** Shown as a narrow strip on the board (name and count). */
  collapsed?: boolean;
}

export interface Label {
  id: string;
  name: string;
  color: string; // hex
}

export interface Project {
  id: string;
  name: string;
  /** Short uppercase key used as story id prefix, e.g. WEB -> WEB-1 */
  key: string;
  color: string; // hex
  /** Next story number to hand out. Numbers are never reused. */
  nextNumber: number;
  columns: Column[];
  labels: Label[];
  /** Type given to new stories when none is picked. Missing means 'task'. */
  defaultStoryType?: StoryType;
  order: number;
  createdAt: number;
  updatedAt: number;
}

export type StoryType = 'task' | 'bug' | 'feature' | 'improvement';
export type Priority = 'none' | 'low' | 'medium' | 'high' | 'urgent';

/** Rich text: editor blocks (BlockNote JSON on web, opaque to core) + plain-text mirror for search/previews. */
export interface RichText {
  blocks: unknown[];
  text: string;
}

export const EMPTY_RICH_TEXT: RichText = { blocks: [], text: '' };

export interface Epic {
  id: string;
  projectId: string;
  name: string;
  description: RichText;
  color: string;
  startDate: string | null; // YYYY-MM-DD
  dueDate: string | null; // YYYY-MM-DD (deadline)
  order: number;
  createdAt: number;
  updatedAt: number;
}

/** A file attached to a story. Only this description is in the data file; the bytes are stored next to it. */
export interface Attachment {
  id: string;
  name: string;
  /** MIME type, e.g. image/png ('' when unknown). */
  type: string;
  size: number;
  createdAt: number;
}

export interface Story {
  id: string;
  projectId: string;
  /** Sequential number within the project. Display id = `${project.key}-${number}` */
  number: number;
  title: string;
  description: RichText;
  epicId: string | null;
  /** Set on a sub task: the story it belongs to. Only one level deep (a sub task has no sub tasks). */
  parentId: string | null;
  columnId: string;
  order: number;
  type: StoryType;
  priority: Priority;
  labelIds: string[];
  dueDate: string | null; // YYYY-MM-DD
  /** Files attached to the story (images, documents…). */
  attachments: Attachment[];
  /** When set, the story is archived: hidden from the board but kept (and counted in epic progress). */
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Note {
  id: string;
  projectId: string;
  title: string;
  /** Editor document (BlockNote blocks JSON on web). Opaque to core. */
  content: unknown[];
  /** Plain-text excerpt for lists & search, produced by the editor host. */
  excerpt: string;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

/**
 * Who made a change. Changes made in the app are the user's; the CLI and the MCP server say which
 * AI agent (or script) is using them, so the history shows who moved a card.
 */
export interface Actor {
  /** 'user': someone in the app. 'agent': an AI agent. 'cli': the command line (no agent detected). 'plugin': a plugin. */
  kind: 'user' | 'agent' | 'cli' | 'plugin';
  /** Display name, e.g. "Claude Code" or "GitHub Sync". */
  name?: string;
}

export const USER_ACTOR: Actor = { kind: 'user' };

/** A comment on a story. */
export interface Comment {
  id: string;
  storyId: string;
  projectId: string;
  /** Markdown. */
  text: string;
  author: Actor;
  createdAt: number;
  updatedAt: number;
}

export type HistoryField = 'title' | 'description' | 'column' | 'type' | 'priority' | 'labels' | 'epic' | 'due' | 'parent' | 'attachments';

/** One changed field. Values are what was shown at the time (column and label names, story IDs…). The description is not copied: only that it changed. */
export interface HistoryChange {
  field: HistoryField;
  from?: string | null;
  to?: string | null;
}

/** One entry in a story's history: when, who and what changed. */
export interface HistoryEntry {
  id: string;
  storyId: string;
  projectId: string;
  at: number;
  actor: Actor;
  action: 'created' | 'updated' | 'moved' | 'archived' | 'restored';
  changes: HistoryChange[];
  /** Last change folded into this entry (text edits a few minutes apart are kept as one entry). */
  updatedAt?: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemePreference;
  activeProjectId: string | null;
  sidebarProjectsExpanded: boolean;
  boardView: 'backlog' | 'board' | 'list' | 'archive';
  /** The list beside Notes and Epics is collapsed. */
  listCollapsed?: boolean;
}

export interface AppData {
  version: 1;
  projects: Project[];
  stories: Story[];
  epics: Epic[];
  notes: Note[];
  /** Comments on stories (a list of their own, so comments from the app and an agent merge cleanly). */
  comments: Comment[];
  /** Story history, oldest first. */
  history: HistoryEntry[];
  settings: Settings;
}

export interface StoryFilters {
  search: string;
  labelIds: string[];
  priorities: Priority[];
  types: StoryType[];
  /** Epic ids; the special value NO_EPIC matches stories without an epic. */
  epicIds: string[];
}

export const NO_EPIC = '__none__';
