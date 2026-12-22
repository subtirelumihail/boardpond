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

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemePreference;
  activeProjectId: string | null;
  sidebarProjectsExpanded: boolean;
  boardView: 'backlog' | 'board' | 'list' | 'archive';
}

export interface AppData {
  version: 1;
  projects: Project[];
  stories: Story[];
  epics: Epic[];
  notes: Note[];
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
