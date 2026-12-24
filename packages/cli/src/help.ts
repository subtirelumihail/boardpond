export const HELP = `boardpond: command-line access to your Boardpond data

It reads and writes the same local file as the desktop app. The app picks up changes live.
Story IDs are PROJECTKEY-NUMBER (e.g. WEB-12) and are assigned automatically.

USAGE
  boardpond <noun> <verb> [args] [--flags]
  boardpond mcp                                   run as an MCP server (stdin/stdout)

GLOBAL FLAGS
  --json              Machine-readable JSON output (errors become {"error": "..."})
  --data <file>       Use another data file (or set BOARDPOND_DATA)
  --project <KEY>     Project by key, name or id. Optional when only one project exists.
  --as "Name"         Who is making the change, shown in story history and on comments
                      (or set BOARDPOND_ACTOR). Claude Code and Gemini CLI are recognised
                      on their own; otherwise changes show as "Command line".

PROJECTS
  project list
  project show [KEY]
  project create "Name" [--key KEY] [--color #hex]
  project update KEY [--name "New name"] [--key NEW] [--color #hex] [--default-type feature]
  project delete KEY --yes

STORIES
  story list [--project KEY] [--column "In Progress"] [--epic "Epic name"|none]
             [--label Frontend] [--priority high] [--search text] [--archived | --all]
             [--parent WEB-12|none]           (sub tasks of a story / only top-level stories)
             [--limit N] [--full]
      With --json each story is short (id, title, column, status, type, priority, labels,
      epic, parent, subtasks {done, total}, comments count, dueDate, archived), so agents
      don't spend context on descriptions. --full returns everything, like story show.
  story show WEB-12
      Includes "attachments": [{name, type, size, path}] (path = the file on disk, readable by agents)
      and "comments".
  story comment WEB-12 "Text"                (Markdown; - reads stdin, @file.md reads a file)
  story comments WEB-12
  story history WEB-12 [--limit N]           (when it changed, what changed and who changed it)
  story add "Title" --project KEY [--column "To Do"] [--description TEXT]
             [--type task|feature|bug|improvement] [--priority none|low|medium|high|urgent]
             [--labels "Frontend,Backend"] [--epic "Epic name"] [--due YYYY-MM-DD]
             [--parent WEB-12]                (create it as a sub task of WEB-12)
  story update WEB-12 [--title ...] [--description ...] [--column ...] [--type ...]
             [--priority ...] [--labels a,b|none] [--add-labels a,b] [--remove-labels a,b]
             [--epic "Epic name"|none] [--due YYYY-MM-DD|none] [--parent WEB-12|none]
  story move WEB-12 "Done" [--comment "Why, and what was done"]
             (--comment also works on story update; agents: always say why you moved a card)
  story duplicate WEB-12 [WEB-13 ...] [--to KEY] [--no-subtasks]
                                            (aliases: copy, clone; --to copies into another project,
                                             matching columns/labels/epics by name)
  story archive WEB-12 [WEB-13 ...]
  story unarchive WEB-12 [...]              (alias: restore)
  story delete WEB-12 [...] --yes

EPICS
  epic list [--project KEY]
  epic show "Epic name"|<id> [--project KEY]
  epic create "Name" --project KEY [--description TEXT] [--start YYYY-MM-DD] [--due YYYY-MM-DD]
             [--color #hex] [--stories WEB-1,WEB-2]
  epic update "Epic name"|<id> [--project KEY] [--name ...] [--description ...] [--start ...|none]
             [--due ...|none] [--color #hex] [--add-stories WEB-3,WEB-4] [--remove-stories WEB-5]
  epic delete "Epic name"|<id> [--project KEY] --yes      (stories are kept, just unlinked)

COLUMNS & LABELS
  column list --project KEY
  column add "Review" --project KEY [--type backlog|todo|doing|done (default todo)] [--position N]
  column update "Review" --project KEY [--name ...] [--type ...] [--position N]
  column archive "Done" --project KEY       (archive every story in the column)
  column delete "Review" --project KEY --yes
  label list --project KEY
  label create "Name" --project KEY [--color #hex]
  label update "Name" --project KEY [--name ...] [--color #hex]
  label delete "Name" --project KEY --yes

OTHER
  where               Print the data file path
  help                This text

NOTES
  - Columns can be referred to by name or by type: backlog, todo, doing, done.
  - Unknown labels passed to --labels / --add-labels are created automatically.
  - Descriptions are Markdown (headings, lists, **bold**, \`code\`, links). Pass
    --description -  to read from stdin, or --description @file.md to read a file.
    "\\n" in a value becomes a newline.
  - Reference other items in a description with a #pb: link; the app shows them as
    clickable chips:  [WEB-12](#pb:story/WEB-12)  [Payments](#pb:epic/Payments)
    [Pricing ideas](#pb:note/Pricing%20ideas)
  - Sub tasks are stories with a parent (one level deep). They have their own ID and column,
    start in their parent's epic, and are listed under "subtasks" when you show the parent.
    Deleting a parent keeps its sub tasks as normal stories.
  - Deleting anything requires --yes. Archiving is reversible.
  - The desktop app keeps its own copy in memory and reloads when this file changes.
    Data from the web version (browser storage) is not visible to the CLI.

EXAMPLES
  boardpond project create "Mobile App" --key APP
  boardpond epic create "Onboarding" --project APP --due 2027-02-01
  boardpond story add "Build sign-up screen" --project APP --epic Onboarding --labels Frontend --priority high
  boardpond story move APP-1 doing
  boardpond story list --project APP --column todo --json
  boardpond story comment APP-1 "Done: the form validates emails now"
  boardpond story history APP-1
`;
