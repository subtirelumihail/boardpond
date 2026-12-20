import type { AppState } from '@boardpond/core';

const p = (text: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text, styles: {} }] : [] });
const h = (text: string, level: 1 | 2 | 3) => ({ type: 'heading', props: { level }, content: [{ type: 'text', text, styles: {} }] });
const li = (text: string, type = 'bulletListItem') => ({ type, content: [{ type: 'text', text, styles: {} }] });

/** First-run sample data so the app doesn't open empty. */
export function seed(api: AppState) {
  const web = api.createProject({ name: 'Website', key: 'WEB', color: '#5b5bd6' });
  const cols = Object.fromEntries(web.columns.map((c) => [c.kind, c.id]));
  const [fe, be, design] = web.labels;
  const stories: Parameters<AppState['createStory']>[1][] = [
    { title: 'Collect content for the about page', columnId: cols.backlog, type: 'task', priority: 'low' },
    { title: 'Explore dark mode color palette', columnId: cols.backlog, type: 'feature', labelIds: [design.id] },
    { title: 'Build pricing page layout', columnId: cols.todo, type: 'feature', priority: 'high', labelIds: [fe.id, design.id] },
    { title: 'Contact form does not validate email', columnId: cols.todo, type: 'bug', priority: 'urgent', labelIds: [fe.id] },
    { title: 'Set up newsletter API endpoint', columnId: cols.doing, type: 'task', priority: 'medium', labelIds: [be.id] },
    { title: 'Improve hero image loading', columnId: cols.doing, type: 'improvement', priority: 'medium', labelIds: [fe.id] },
    { title: 'Choose a font pairing', columnId: cols.done, type: 'task', labelIds: [design.id] },
  ];
  const launch = api.createEpic(web.id, {
    name: 'Public launch',
    color: '#5b5bd6',
    dueDate: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10),
    description: {
      text: 'Everything needed to launch the new marketing site.',
      blocks: [p('Everything needed to launch the new marketing site.'), li('Pricing and contact pages live'), li('No open urgent bugs')],
    },
  });
  const created = stories.map((s) => api.createStory(web.id, s));
  for (const i of [2, 3, 4, 6]) api.updateStory(created[i].id, { epicId: launch.id });

  api.createNote(web.id, {
    title: 'Getting started',
    excerpt: 'Notes belong to a project. Use / for blocks, export as Markdown or PDF.',
    content: [
      h('Welcome to your notes', 1),
      p('Notes belong to a project. Every project has its own board and its own notes.'),
      h('Tips', 2),
      li('Type / to insert headings, lists, tables, images and more.'),
      li('Select text to format it.'),
      li('Use the ••• menu to export the note as Markdown or PDF.'),
      { type: 'checkListItem', props: { checked: true }, content: [{ type: 'text', text: 'Create a project', styles: {} }] },
      { type: 'checkListItem', props: { checked: false }, content: [{ type: 'text', text: 'Write your first note', styles: {} }] },
    ],
  });
  api.setActiveProject(web.id);
}
