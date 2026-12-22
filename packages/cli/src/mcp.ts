/**
 * `boardpond mcp`: a Model Context Protocol server on stdin/stdout (JSON-RPC, one message per line).
 * Every tool runs the matching CLI command, so agents get exactly the same rules and output.
 */
import { runCli } from './cli';
import { host } from './host';

const VERSION = '0.1.0';

type Json = Record<string, unknown>;
interface Prop {
  type: 'string' | 'array' | 'boolean' | 'integer';
  description: string;
  enum?: string[];
}
interface Tool {
  name: string;
  description: string;
  props: Record<string, Prop>;
  required?: string[];
  /** CLI words, then the input fields passed as positional args, then the rest become --flags. */
  cmd: string[];
  positional?: string[];
  /** input field → CLI flag, when they differ */
  flags?: Record<string, string>;
}

const s = (description: string, e?: string[]): Prop => ({ type: 'string', description, ...(e ? { enum: e } : {}) });
const list = (description: string): Prop => ({ type: 'array', description });

const PROJECT = s('Project key (e.g. WEB) or name');
const STORY = s('Story ID, e.g. WEB-12');
const COLUMN = s('Column name ("In Progress") or status type: backlog, todo, doing, done');
const PRIORITY = s('Priority', ['none', 'low', 'medium', 'high', 'urgent']);
const TYPE = s('Story type', ['task', 'feature', 'bug', 'improvement']);
const DATE = s('Date as YYYY-MM-DD, or "none" to clear');
const MD = s('Markdown text');
const EPIC = s('Epic name or id ("none" to unlink)');
const PARENT = s('Parent story ID (e.g. WEB-12) to make this a sub task; "none" for a top-level story');

const TOOLS: Tool[] = [
  { name: 'list_projects', description: 'List projects with their keys, columns and counts.', props: {}, cmd: ['project', 'list'] },
  { name: 'get_project', description: 'One project: columns (with status types), labels, counts, next story ID.', props: { project: PROJECT }, required: ['project'], cmd: ['project', 'show'], positional: ['project'] },
  { name: 'create_project', description: 'Create a project. The key prefixes story IDs (APP → APP-1).', props: { name: s('Project name'), key: s('Optional key, up to 6 letters/digits'), color: s('Optional #hex color') }, required: ['name'], cmd: ['project', 'create'], positional: ['name'] },
  { name: 'update_project', description: 'Rename a project or change its key, color or default story type.', props: { project: PROJECT, name: s('New name'), key: s('New key'), color: s('#hex color'), default_type: s('Type given to new stories when none is passed', ['task', 'feature', 'bug', 'improvement']) }, required: ['project'], cmd: ['project', 'update'], positional: ['project'], flags: { default_type: 'default-type' } },

  { name: 'list_stories', description: 'Stories in board order. Archived stories are left out unless archived=true.', props: { project: PROJECT, column: COLUMN, epic: EPIC, label: s('Label name'), priority: PRIORITY, search: s('Text to find in title/description'), parent: s('Only sub tasks of this story ID; "none" for top-level stories only'), archived: { type: 'boolean', description: 'Only archived stories' } }, cmd: ['story', 'list'] },
  { name: 'get_story', description: 'One story with its description (Markdown), parent and sub tasks.', props: { id: STORY }, required: ['id'], cmd: ['story', 'show'], positional: ['id'] },
  { name: 'create_story', description: 'Add a story to a board. Unknown labels are created. Pass parent to create a sub task (project is then optional).', props: { project: PROJECT, title: s('Title'), column: COLUMN, description: MD, type: TYPE, priority: PRIORITY, labels: list('Label names'), epic: EPIC, due: DATE, parent: PARENT }, required: ['title'], cmd: ['story', 'add'], positional: ['title'] },
  { name: 'update_story', description: 'Change a story. Only the fields you pass change.', props: { id: STORY, title: s('Title'), description: MD, column: COLUMN, type: TYPE, priority: PRIORITY, labels: list('Replace all labels'), add_labels: list('Labels to add'), remove_labels: list('Labels to remove'), epic: EPIC, due: DATE, parent: PARENT }, required: ['id'], cmd: ['story', 'update'], positional: ['id'], flags: { add_labels: 'add-labels', remove_labels: 'remove-labels' } },
  { name: 'move_story', description: 'Move a story to another column (to the bottom).', props: { id: STORY, column: COLUMN }, required: ['id', 'column'], cmd: ['story', 'move'], positional: ['id', 'column'] },
  { name: 'duplicate_stories', description: 'Copy stories (with their sub tasks), in the same project or into another one (to = project key). In another project, columns, labels and epics are matched by name; missing labels are created. Returns the copies.', props: { ids: list('Story IDs'), to: s('Project key to copy into (default: same project)'), no_subtasks: { type: 'boolean', description: "Don't copy sub tasks" } }, required: ['ids'], cmd: ['story', 'duplicate'], positional: ['ids'], flags: { no_subtasks: 'no-subtasks' } },
  { name: 'archive_stories', description: 'Archive stories (off the board, kept, can be restored). Prefer this to deleting.', props: { ids: list('Story IDs') }, required: ['ids'], cmd: ['story', 'archive'], positional: ['ids'] },
  { name: 'restore_stories', description: 'Bring archived stories back to their column.', props: { ids: list('Story IDs') }, required: ['ids'], cmd: ['story', 'unarchive'], positional: ['ids'] },
  { name: 'delete_stories', description: 'Delete stories for good (no undo). Only when the user asks; otherwise archive.', props: { ids: list('Story IDs') }, required: ['ids'], cmd: ['story', 'delete', '--yes'], positional: ['ids'] },

  { name: 'list_epics', description: 'Epics with deadlines and progress {total, done, inProgress, percent}.', props: { project: PROJECT }, cmd: ['epic', 'list'] },
  { name: 'get_epic', description: 'One epic with its stories and progress.', props: { epic: s('Epic name or id'), project: PROJECT }, required: ['epic'], cmd: ['epic', 'show'], positional: ['epic'] },
  { name: 'create_epic', description: 'Create an epic, optionally linking stories.', props: { project: PROJECT, name: s('Epic name'), description: MD, start: DATE, due: DATE, color: s('#hex color'), stories: list('Story IDs to link') }, required: ['project', 'name'], cmd: ['epic', 'create'], positional: ['name'] },
  { name: 'update_epic', description: 'Change an epic, or link/unlink stories.', props: { epic: s('Epic name or id'), project: PROJECT, name: s('New name'), description: MD, start: DATE, due: DATE, color: s('#hex color'), add_stories: list('Story IDs to link'), remove_stories: list('Story IDs to unlink') }, required: ['epic'], cmd: ['epic', 'update'], positional: ['epic'], flags: { add_stories: 'add-stories', remove_stories: 'remove-stories' } },
  { name: 'delete_epic', description: 'Delete an epic. Its stories are kept, just unlinked. Only when the user asks.', props: { epic: s('Epic name or id'), project: PROJECT }, required: ['epic'], cmd: ['epic', 'delete', '--yes'], positional: ['epic'] },

  { name: 'add_column', description: 'Add a board column.', props: { project: PROJECT, name: s('Column name'), type: s('Status type (default todo)', ['backlog', 'todo', 'doing', 'done']), position: { type: 'integer', description: '1-based position' } }, required: ['project', 'name'], cmd: ['column', 'add'], positional: ['name'] },
  { name: 'archive_column', description: 'Archive every story in a column.', props: { project: PROJECT, column: COLUMN }, required: ['project', 'column'], cmd: ['column', 'archive'], positional: ['column'] },
  { name: 'create_label', description: 'Create a label in a project.', props: { project: PROJECT, name: s('Label name'), color: s('#hex color') }, required: ['project', 'name'], cmd: ['label', 'create'], positional: ['name'] },
];

const INSTRUCTIONS = `Boardpond is the user's local project board (desktop app). Projects have keys (WEB); stories have IDs like WEB-12.
Call list_projects first. Columns can be named or given by status type (backlog, todo, doing, done).
Descriptions are Markdown; reference another item with a link like [WEB-12](#pb:story/WEB-12), [Payments](#pb:epic/Payments) or [Ideas](#pb:note/Ideas). Prefer archive_stories to delete_stories; delete only when the user asks.
Every change shows in the open app within a second.`;

function toArgv(tool: Tool, input: Json): string[] {
  const argv = [...tool.cmd];
  const value = (v: unknown) => (Array.isArray(v) ? v.join(',') : String(v));
  for (const p of tool.positional ?? []) {
    const v = input[p];
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) argv.push(...v.map(String));
    else argv.push(String(v));
  }
  for (const [k, v] of Object.entries(input)) {
    if (tool.positional?.includes(k) || v === undefined || v === null) continue;
    if (!(k in tool.props)) continue;
    const name = tool.flags?.[k] ?? k;
    if (typeof v === 'boolean') {
      if (v) argv.push(`--${name}`);
    } else argv.push(`--${name}=${value(v)}`);
  }
  argv.push('--json');
  return argv;
}

async function callTool(name: string, input: Json) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { content: [{ type: 'text', text: `Unknown tool ${name}` }], isError: true };
  let text = '';
  const code = await runCli(toArgv(tool, input ?? {}), (t) => (text += t));
  return { content: [{ type: 'text', text: text.trim() }], isError: code !== 0 };
}

export async function runMcp(): Promise<number> {
  const h = host();
  const send = (msg: Json) => h.out(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
  for (let line = h.readLine(); line !== null; line = h.readLine()) {
    if (!line.trim()) continue;
    let req: { id?: string | number; method?: string; params?: Json };
    try {
      req = JSON.parse(line);
    } catch {
      send({ id: null, error: { code: -32700, message: 'Parse error' } });
      continue;
    }
    const { id, method, params = {} } = req;
    if (id === undefined) continue; // notifications (initialized, cancelled, …)
    try {
      if (method === 'initialize') {
        send({
          id,
          result: {
            protocolVersion: (params.protocolVersion as string) ?? '2025-06-18',
            capabilities: { tools: {} },
            serverInfo: { name: 'boardpond', version: VERSION },
            instructions: INSTRUCTIONS,
          },
        });
      } else if (method === 'ping') send({ id, result: {} });
      else if (method === 'tools/list')
        send({
          id,
          result: {
            tools: TOOLS.map((t) => ({
              name: t.name,
              description: t.description,
              inputSchema: {
                type: 'object',
                properties: Object.fromEntries(
                  Object.entries(t.props).map(([k, p]) => [k, p.type === 'array' ? { type: 'array', items: { type: 'string' }, description: p.description } : p]),
                ),
                ...(t.required ? { required: t.required } : {}),
              },
            })),
          },
        });
      else if (method === 'tools/call') send({ id, result: await callTool(params.name as string, (params.arguments as Json) ?? {}) });
      else send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
    } catch (err) {
      send({ id, error: { code: -32603, message: (err as Error)?.message ?? String(err) } });
    }
  }
  return 0;
}
