import { uid } from './ids';
import type { AppData, Column, Label, Priority, Settings, StoryType } from './types';

export const PROJECT_COLORS = [
  '#5b5bd6', // indigo
  '#0e7c86', // teal
  '#2f80ed', // blue
  '#d6409f', // pink
  '#e5484d', // red
  '#f76b15', // orange
  '#ca8a04', // amber
  '#30a46c', // green
  '#8e4ec6', // purple
  '#64748b', // slate
];

export const LABEL_COLORS = [
  '#e5484d',
  '#f76b15',
  '#ca8a04',
  '#30a46c',
  '#0e7c86',
  '#2f80ed',
  '#5b5bd6',
  '#8e4ec6',
  '#d6409f',
  '#64748b',
];

export const STORY_TYPES: { value: StoryType; label: string }[] = [
  { value: 'task', label: 'Task' },
  { value: 'feature', label: 'Feature' },
  { value: 'bug', label: 'Bug' },
  { value: 'improvement', label: 'Improvement' },
];

export const PRIORITIES: { value: Priority; label: string; rank: number }[] = [
  { value: 'urgent', label: 'Urgent', rank: 4 },
  { value: 'high', label: 'High', rank: 3 },
  { value: 'medium', label: 'Medium', rank: 2 },
  { value: 'low', label: 'Low', rank: 1 },
  { value: 'none', label: 'No priority', rank: 0 },
];

export function defaultColumns(): Column[] {
  return [
    { id: uid(), name: 'Backlog', kind: 'backlog' },
    { id: uid(), name: 'To Do', kind: 'todo' },
    { id: uid(), name: 'In Progress', kind: 'doing' },
    { id: uid(), name: 'Done', kind: 'done' },
  ];
}

export function defaultLabels(): Label[] {
  return [
    { id: uid(), name: 'Frontend', color: '#2f80ed' },
    { id: uid(), name: 'Backend', color: '#8e4ec6' },
    { id: uid(), name: 'Design', color: '#d6409f' },
  ];
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  activeProjectId: null,
  sidebarProjectsExpanded: true,
  boardView: 'board',
};

export function emptyData(): AppData {
  return { version: 1, projects: [], stories: [], epics: [], notes: [], comments: [], history: [], settings: { ...DEFAULT_SETTINGS } };
}
