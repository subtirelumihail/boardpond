import { useEffect, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { isTauri } from '../platform/env';
import { toast } from './ui/Toast';

interface CliStatus {
  installed: boolean;
  path: string;
  exe: string;
  command: string;
  note: string | null;
}

const invoke = async <T,>(cmd: string) => (await import('@tauri-apps/api/core')).invoke<T>(cmd);
const shellQuote = (s: string) => (/[\s'"]/.test(s) ? `"${s}"` : s);

function agentInstructions(cmd: string) {
  return `## Boardpond
My project board is the Boardpond desktop app. Read and change it with the \`${cmd}\` command:
- Run \`${cmd} help\` once for the full reference.
- Always pass \`--json\`. Start with \`${cmd} project list --json\` to get project keys.
- Story IDs look like WEB-12. Columns can be named or given as backlog, todo, doing, done.
- Descriptions are Markdown. Archive instead of deleting unless I ask (\`story archive\`).
- Examples: \`${cmd} story add "Title" --project WEB --column todo --labels Backend --json\`,
  \`${cmd} story move WEB-12 done --json\`, \`${cmd} epic list --project WEB --json\`.
`;
}

function CopyRow({ label, text, display }: { label: string; text: string; display?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <div className="cli-copy">
      <div className="cli-copy-label">{label}</div>
      <div className="cli-copy-row">
        <code title={text}>{display ?? text}</code>
        <button className="icon-btn" onClick={copy} aria-label={`Copy ${label}`} title="Copy">
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
    </div>
  );
}

export function CommandLineSettings() {
  const [status, setStatus] = useState<CliStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isTauri) invoke<CliStatus>('cli_status').then(setStatus, (e) => console.error(e));
  }, []);

  const run = async (cmd: 'cli_install' | 'cli_uninstall') => {
    setBusy(true);
    try {
      const s = await invoke<CliStatus>(cmd);
      setStatus(s);
      toast(cmd === 'cli_install' ? 'The boardpond command is installed' : 'The boardpond command was removed');
    } catch (e) {
      if (String(e) !== 'Cancelled') toast(String(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!isTauri) {
    return (
      <p className="form-hint">
        The <code>boardpond</code> command and AI agent access come with the desktop app. Browser data stays in this browser.
      </p>
    );
  }
  if (!status) return null;
  const cmd = shellQuote(status.command);

  return (
    <>
      <p className="form-hint">
        AI agents (Claude Code, Codex, Cursor…) and scripts can read and change your boards with the <code>boardpond</code> command. Their changes show up here within a second.
      </p>
      <div className="cli-status">
        <Terminal size={15} />
        <div className="cli-status-text">
          {status.installed ? (
            <>
              <span className="cli-dot on" /> Installed at <code>{status.path}</code>
            </>
          ) : (
            <>
              <span className="cli-dot" /> Not on your PATH yet
            </>
          )}
        </div>
        {status.installed ? (
          <button className="btn" disabled={busy} onClick={() => run('cli_uninstall')}>
            Remove
          </button>
        ) : (
          <button className="btn primary" disabled={busy} onClick={() => run('cli_install')}>
            Install command
          </button>
        )}
      </div>
      {status.note && <p className="form-hint cli-note">{status.note}</p>}
      <CopyRow label="Connect Claude Code (MCP server)" text={`claude mcp add boardpond -- ${cmd} mcp`} />
      <CopyRow label="Instructions for any agent (paste into CLAUDE.md / AGENTS.md)" text={agentInstructions(cmd)} display={`## Boardpond — use the \`${status.installed ? 'boardpond' : 'Boardpond'}\` command…`} />
      {!status.installed && <CopyRow label="Or call it by its full path" text={cmd} />}
    </>
  );
}
