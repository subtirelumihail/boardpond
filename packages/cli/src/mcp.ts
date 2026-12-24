/**
 * `boardpond mcp`: a Model Context Protocol server on stdin/stdout (JSON-RPC, one message per line).
 * Every tool runs the matching CLI command, so agents get exactly the same rules and output.
 */
import { agentInstructions, type Actor } from '@boardpond/core';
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

  { name: 'list_stories', description: 'Stories in board order, short: id, title, column, status, type, priority, labels, epic, parent, sub task progress, comment count, due date. No descriptions: use get_story for one story in full. Filter (column, epic…) to keep the list small. Archived stories are left out unless archived=true.', props: { project: PROJECT, column: COLUMN, epic: EPIC, label: s('Label name'), priority: PRIORITY, search: s('Text to find in title/description'), parent: s('Only sub tasks of this story ID; "none" for top-level stories only'), archived: { type: 'boolean', description: 'Only archived stories' }, limit: { type: 'integer', description: 'At most this many stories' }, full: { type: 'boolean', description: 'Everything about each story (descriptions, sub tasks, attachments, comments). Uses much more context.' } }, cmd: ['story', 'list'] },
  { name: 'get_story', description: 'One story in full: description (Markdown), parent, sub tasks, attachments and comments.', props: { id: STORY }, required: ['id'], cmd: ['story', 'show'], positional: ['id'] },
  { name: 'add_comment', description: 'Comment on a story (Markdown), e.g. to say what you did, found or need. Shown in the app under your name.', props: { id: STORY, text: MD }, required: ['id', 'text'], cmd: ['story', 'comment'], positional: ['id'] },
  { name: 'get_story_history', description: "A story's history: when it changed, what changed (column, title, priority…) and who changed it (the user or which agent).", props: { id: STORY, limit: { type: 'integer', description: 'Only the last N entries' } }, required: ['id'], cmd: ['story', 'history'], positional: ['id'] },
  { name: 'create_story', description: 'Add a story to a board. Unknown labels are created. Pass parent to create a sub task (project is then optional).', props: { project: PROJECT, title: s('Title'), column: COLUMN, description: MD, type: TYPE, priority: PRIORITY, labels: list('Label names'), epic: EPIC, due: DATE, parent: PARENT }, required: ['title'], cmd: ['story', 'add'], positional: ['title'] },
  { name: 'update_story', description: 'Change a story. Only the fields you pass change. When you change its column, also pass comment: why, and what you did.', props: { id: STORY, comment: s('A comment to add with this change (Markdown): why, and what you did. Expected when column changes.'), title: s('Title'), description: MD, column: COLUMN, type: TYPE, priority: PRIORITY, labels: list('Replace all labels'), add_labels: list('Labels to add'), remove_labels: list('Labels to remove'), epic: EPIC, due: DATE, parent: PARENT }, required: ['id'], cmd: ['story', 'update'], positional: ['id'], flags: { add_labels: 'add-labels', remove_labels: 'remove-labels' } },
  { name: 'move_story', description: "Move a story to another column (to the bottom), with a comment saying why you moved it and what you did (the user reads it on the card). E.g. to In Progress: what you're about to do; to Done: what you did and how you checked it.", props: { id: STORY, column: COLUMN, comment: s('Why you moved it and what you did (Markdown). Posted as your comment on the story.') }, required: ['id', 'column', 'comment'], cmd: ['story', 'move'], positional: ['id', 'column'] },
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

/** Sent to the agent when it connects: how to work with the board (the same guide the app offers for CLAUDE.md / AGENTS.md). */
const INSTRUCTIONS = agentInstructions(null);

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

/** The MCP client ("claude-code" → "Claude Code"), so changes in the story history say which agent made them. */
let client: Actor | undefined;
const CLIENT_NAMES: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-ai': 'Claude', 'cursor-vscode': 'Cursor', cursor: 'Cursor', 'gemini-cli-mcp-client': 'Gemini CLI', codex: 'Codex', 'codex-mcp-client': 'Codex', windsurf: 'Windsurf', zed: 'Zed', 'Visual Studio Code': 'VS Code' };
function clientActor(info: unknown): Actor | undefined {
  const name = typeof (info as { name?: unknown })?.name === 'string' ? ((info as { name: string }).name).trim() : '';
  if (!name) return undefined;
  const nice = CLIENT_NAMES[name] ?? CLIENT_NAMES[name.toLowerCase()] ?? name.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
  return { kind: 'agent', name: nice };
}

async function callTool(name: string, input: Json) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { content: [{ type: 'text', text: `Unknown tool ${name}` }], isError: true };
  let text = '';
  const code = await runCli(toArgv(tool, input ?? {}), (t) => (text += t), { actor: client, compact: true });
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
        client = clientActor(params.clientInfo);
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
