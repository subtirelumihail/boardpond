import { useEffect, useState } from 'react';
import { agentInstructions } from '@boardpond/core';
import { Check, ChevronDown, ChevronUp, Copy, Terminal } from 'lucide-react';
import { isTauri, isWindows } from '../platform/env';
import { cx } from '../lib/format';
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

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <button className="btn sm" onClick={copy} aria-label={`Copy ${label}`}>
      {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

/** A code snippet with a Copy button. */
function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="mcp-step">
      <div className="mcp-step-head">
        <span>{label}</span>
        <CopyButton text={code} label={label} />
      </div>
      <pre className="mcp-code">{code}</pre>
    </div>
  );
}

interface Setup {
  id: string;
  name: string;
  steps: { label: string; code: string }[];
  note?: string;
}

/**
 * How to add Boardpond's MCP server to each AI tool. Terminal tools use `cmd` ("boardpond" once installed);
 * config files use the full path, because apps started from the Dock / Start menu don't see your PATH.
 */
function mcpSetups(cmd: string, exe: string): Setup[] {
  const home = (unix: string, win: string) => (isWindows ? win : unix);
  const servers = (key: string, extra: Record<string, unknown> = {}) =>
    JSON.stringify({ [key]: { boardpond: { ...extra, command: exe, args: ['mcp'] } } }, null, 2);
  return [
    {
      id: 'claude-code',
      name: 'Claude Code',
      steps: [{ label: 'Run in a terminal', code: `claude mcp add --scope user boardpond -- ${cmd} mcp` }],
      note: '--scope user makes it available in every project. Leave it out to add it to the current project only.',
    },
    {
      id: 'codex',
      name: 'Codex',
      steps: [
        { label: 'Run in a terminal', code: `codex mcp add boardpond -- ${cmd} mcp` },
        { label: `Or add to ${home('~/.codex/config.toml', '%USERPROFILE%\\.codex\\config.toml')}`, code: `[mcp_servers.boardpond]\ncommand = '${exe}'\nargs = ["mcp"]` },
      ],
    },
    {
      id: 'cursor',
      name: 'Cursor',
      steps: [{ label: `Add to ${home('~/.cursor/mcp.json', '%USERPROFILE%\\.cursor\\mcp.json')}`, code: servers('mcpServers') }],
      note: 'Or Cursor Settings → MCP → Add new global MCP server. Already have other servers? Add the "boardpond" entry next to them.',
    },
    {
      id: 'gemini',
      name: 'Gemini CLI',
      steps: [
        { label: 'Run in a terminal', code: `gemini mcp add --scope user boardpond ${cmd} mcp` },
        { label: `Or add to ${home('~/.gemini/settings.json', '%USERPROFILE%\\.gemini\\settings.json')}`, code: servers('mcpServers') },
      ],
    },
    {
      id: 'vscode',
      name: 'VS Code',
      steps: [{ label: 'Command Palette → "MCP: Open User Configuration", then add', code: servers('servers', { type: 'stdio' }) }],
      note: 'For GitHub Copilot in agent mode. To share it with a project instead, put it in .vscode/mcp.json.',
    },
    {
      id: 'windsurf',
      name: 'Windsurf',
      steps: [{ label: `Add to ${home('~/.codeium/windsurf/mcp_config.json', '%USERPROFILE%\\.codeium\\windsurf\\mcp_config.json')}`, code: servers('mcpServers') }],
    },
    {
      id: 'claude-desktop',
      name: 'Claude Desktop',
      steps: [{ label: 'Settings → Developer → Edit Config, then add to claude_desktop_config.json', code: servers('mcpServers') }],
      note: 'Restart Claude Desktop afterwards.',
    },
    {
      id: 'other',
      name: 'Other',
      steps: [
        { label: 'Any MCP client: start this command (stdio)', code: `${exe} mcp` },
        { label: 'Most clients take a config like', code: servers('mcpServers') },
      ],
    },
  ];
}

function McpSetup({ cmd, exe }: { cmd: string; exe: string }) {
  const setups = mcpSetups(cmd, exe);
  const [tab, setTab] = useState(setups[0].id);
  const setup = setups.find((x) => x.id === tab) ?? setups[0];
  return (
    <div className="cli-block">
      <div className="cli-copy-label">Connect an AI agent (MCP server)</div>
      <p className="form-hint">The agent then sees your boards as tools, and the instructions below come with them.</p>
      <div className="mcp-card">
        <div className="mcp-tabs" role="tablist">
          {setups.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === setup.id} className={cx('mcp-tab', x.id === setup.id && 'active')} onClick={() => setTab(x.id)}>
              {x.name}
            </button>
          ))}
        </div>
        <div className="mcp-body" role="tabpanel">
          {setup.steps.map((st) => (
            <Snippet key={st.label} label={st.label} code={st.code} />
          ))}
          {setup.note && <p className="form-hint mcp-note">{setup.note}</p>}
        </div>
      </div>
    </div>
  );
}

function AgentInstructions({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cli-block">
      <div className="mcp-step-head">
        <span className="cli-copy-label">Instructions for any agent</span>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />} {open ? 'Collapse' : 'Expand'}
        </button>
        <CopyButton text={text} label="instructions" />
      </div>
      <p className="form-hint">
        Paste into CLAUDE.md, AGENTS.md or GEMINI.md, or straight into a chat. They say how to find work, write stories, comment and move cards. Agents connected over MCP get them automatically.
      </p>
      <pre className={cx('mcp-code agent-text', !open && 'collapsed')} onClick={() => !open && setOpen(true)}>
        {text}
      </pre>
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
      {!status.installed && <CopyRow label="Or call it by its full path" text={cmd} />}
      <McpSetup cmd={cmd} exe={status.exe} />
      <AgentInstructions text={agentInstructions(cmd)} />
    </>
  );
}
