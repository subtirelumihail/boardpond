import type { EpicProgress } from '@boardpond/core';
import { cx } from '../../lib/format';

export function ProgressBar({ progress, color, compact }: { progress: EpicProgress; color: string; compact?: boolean }) {
  const { total, done, inProgress } = progress;
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <div className={cx('progress', compact && 'compact')} title={`${done} done · ${inProgress} in progress · ${total - done - inProgress} to do`}>
      <span className="progress-done" style={{ width: `${pct(done)}%`, background: color }} />
      <span className="progress-doing" style={{ width: `${pct(inProgress)}%`, background: color }} />
    </div>
  );
}
