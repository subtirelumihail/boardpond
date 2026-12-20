import { useEffect, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, Check, RefreshCw } from 'lucide-react';
import { usePlugins, type SyncButtonEntry } from '../plugins/host';
import { cx, relativeTime } from '../lib/format';
import { toast } from './ui/Toast';

/** Sync buttons registered by plugins (e.g. GitHub Sync), shown above Settings in the sidebar. */
export function SyncButtons() {
  const buttons = usePlugins((s) => s.syncButtons).filter((b) => !b.state.hidden);
  // Keep "Synced 3m ago" fresh.
  const [, tick] = useState(0);
  useEffect(() => {
    if (!buttons.length) return;
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [buttons.length]);
  if (!buttons.length) return null;
  return (
    <>
      {buttons.map((b) => (
        <SyncButton key={b.key} entry={b} />
      ))}
    </>
  );
}

function SyncButton({ entry }: { entry: SyncButtonEntry }) {
  const { spec, state } = entry;
  const [running, setRunning] = useState(false);
  const busy = !!state.busy || running;
  const pending = state.outgoing + state.incoming;
  const enabled = !busy && (pending > 0 || !!state.error);

  const status = busy
    ? 'Syncing…'
    : state.error
      ? 'Sync failed · retry'
      : state.lastSync
        ? `Synced ${relativeTime(state.lastSync)}`
        : 'Never synced';

  const tooltip = [
    `${spec.label}: ${
      busy
        ? 'syncing…'
        : pending
          ? [state.outgoing && `${state.outgoing} change${state.outgoing === 1 ? '' : 's'} to send`, state.incoming && `${state.incoming} new on ${spec.label}`].filter(Boolean).join(', ')
          : 'everything is up to date'
    }`,
    state.lastSync ? `Last synced ${new Date(state.lastSync).toLocaleString()}` : 'Not synced yet',
    ...(state.error ? [`Error: ${state.error}`] : []),
    ...(state.details ?? []),
  ].join('\n');

  const run = async () => {
    if (!enabled) return;
    setRunning(true);
    try {
      await spec.onSync();
    } catch (err) {
      toast(`${spec.label} sync: ${(err as Error)?.message ?? err}`, 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <button
      className={cx('sync-btn', enabled && 'ready', state.error && !busy && 'error')}
      onClick={() => void run()}
      disabled={!enabled}
      title={tooltip}
      aria-label={`Sync with ${spec.label}. ${status}`}
    >
      <span className="sync-icon">
        {state.error && !busy ? <AlertCircle size={16} /> : <RefreshCw size={16} className={cx(busy && 'spin')} />}
      </span>
      <span className="sync-text">
        <span className="sync-title">Sync</span>
        <span className="sync-sub">{status}</span>
      </span>
      {!busy && pending > 0 ? (
        <span className="sync-counts">
          {state.outgoing > 0 && (
            <span title="To send">
              <ArrowUp size={11} />
              {state.outgoing}
            </span>
          )}
          {state.incoming > 0 && (
            <span title="To receive">
              <ArrowDown size={11} />
              {state.incoming}
            </span>
          )}
        </span>
      ) : !busy && !state.error && state.lastSync ? (
        <Check size={14} className="sync-ok" />
      ) : null}
    </button>
  );
}
