/**
 * How an AI agent should work with Boardpond. One text for every place an agent reads it: the MCP server's
 * instructions, and the "Instructions for any agent" the app offers to copy into CLAUDE.md / AGENTS.md.
 */

/** `cmd`: the CLI to use (e.g. "boardpond"), or null to name the MCP tools instead. */
export function agentInstructions(cmd: string | null): string {
  const mcp = cmd === null;
  const t = (tool: string, cli: string) => (mcp ? `\`${tool}\`` : `\`${cmd} ${cli}\``);
  const json = mcp ? '' : ' Always pass `--json` and parse the output; errors print `{"error": "..."}` and exit with code 1.';
  return `## Boardpond
My tasks live in Boardpond, a local project board app. I watch it while you work: every change you make shows on my board within a second, and the story's History says it was you.
${mcp ? 'Use the boardpond MCP tools.' : `Use the \`${cmd}\` command. Run \`${cmd} help\` once for the full reference.`}${json}

### Basics
- Projects have keys (WEB); stories have IDs like WEB-12. Start with ${t('list_projects', 'project list')} to get the keys.
- Columns can be named ("In Progress") or given by status: backlog, todo, doing, done.
- ${t('list_stories', 'story list')} is short on purpose (no descriptions). Filter it (column, epic, label, search) and use ${t('get_story', 'story show WEB-12')} for the story you work on: it has the description, sub tasks, attachments and comments.
- Descriptions and comments are Markdown, and the app renders it: use headings, **bold**, \`code\`, code blocks, - lists and - [ ] checklists to keep them easy to scan. Link other items like [WEB-12](#pb:story/WEB-12), [Payments](#pb:epic/Payments) or [Ideas](#pb:note/Ideas): they show as clickable chips.
- Sub tasks are stories with a parent (one level deep). ${t('get_story', 'story show')} lists them under \`subtasks\`.
- Files attached to a story (screenshots, documents) are listed under \`attachments\` with a \`path\` you can open and read. Look at them: a bug's screenshot often explains it. Attaching files is done in the app.
- Dates are YYYY-MM-DD. It's safe to make changes while the app is open; never edit Boardpond's data file by hand.

### Finding work
- Filter instead of reading everything: ${mcp ? '`list_stories` with `column`, `epic`, `label`, `priority`, `search`, `parent` and `limit`' : `\`${cmd} story list --column todo --limit 20\`, \`--epic "Payments"\`, \`--label Backend\`, \`--priority high\`, \`--search "login"\`, \`--parent WEB-12\``}.
- ${t('list_epics', 'epic list')} shows each epic with its progress; ${t('get_project', 'project show KEY')} shows the columns and labels.

### Creating stories
- Title: what needs to happen, short ("Fix login redirect after sign-up"), not how.
- Type: task, bug, feature or improvement. Priority: none, low, medium, high or urgent (leave it unset unless it's clear).
- Labels and epics: reuse existing ones (check ${t('get_project', 'project show KEY')} and ${t('list_epics', 'epic list')} first). Unknown labels are created, so avoid near-duplicates like "backend" next to "Backend".
- Description: the context and what "done" means. For a bug: steps to reproduce, what happens, what should happen. Link related stories with #pb links.

### When you work on a story
1. Read it with ${t('get_story', 'story show WEB-12')}, including its comments: they may hold my answers or earlier notes.
2. Move it to In Progress before you start, so I can see what you're on. **Every time you move a card, leave a comment saying why you moved it and what you did** (${mcp ? '`move_story` takes it as `comment`' : `\`${cmd} story move WEB-12 doing --comment "Starting: …"\``}). Moving to In Progress: what you're about to do. Moving to Done: what you did, which files changed, and how you checked it. Moving back: what went wrong.
3. For bigger work, split it into sub tasks (${mcp ? '`create_story` with `parent`' : `\`${cmd} story add "Step" --parent WEB-12\``}) and move each one as you go.
4. Comment as you go (${mcp ? '`add_comment`' : `\`${cmd} story comment WEB-12 "…"\``}): what you did, what you found, decisions you made, and questions for me. Keep comments short; one per milestone, not one per command.
5. When it's finished, update the description so it says what was done (keep my original text), then move it to Done with a comment summing up the work. If you're blocked, leave it in In Progress and say why in a comment.
6. Found something else that needs doing? Add a new story to To Do instead of widening this one.

### Rules
- Only work on stories I asked about, or ones in To Do when I asked you to pick one.
- Archive instead of deleting${mcp ? ' (`archive_stories`)' : ' (`story archive`)'}. Delete only when I ask.
- Don't move my stories around or rewrite my text unless that's the task. Use a comment to suggest it.
- ${t('get_story_history', 'story history WEB-12')} shows who changed what and when, if you need to know what happened to a story.
`;
}
