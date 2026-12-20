import type { Priority, StoryType } from '@boardpond/core';
import { Bug, CheckSquare, Sparkles, TrendingUp, MoreHorizontal, AlertTriangle } from 'lucide-react';

export function TypeIcon({ type, size = 14 }: { type: StoryType; size?: number }) {
  const map = {
    task: { Icon: CheckSquare, color: '#2f80ed' },
    feature: { Icon: Sparkles, color: '#8e4ec6' },
    bug: { Icon: Bug, color: '#e5484d' },
    improvement: { Icon: TrendingUp, color: '#30a46c' },
  } as const;
  const { Icon, color } = map[type];
  return <Icon size={size} color={color} strokeWidth={2} aria-label={type} />;
}

/** Signal-bar style priority indicator. */
export function PriorityIcon({ priority, size = 14 }: { priority: Priority; size?: number }) {
  if (priority === 'none') return <MoreHorizontal size={size} className="prio-none" aria-label="No priority" />;
  if (priority === 'urgent')
    return <AlertTriangle size={size} color="#e5484d" strokeWidth={2.2} aria-label="Urgent" />;
  const level = priority === 'high' ? 3 : priority === 'medium' ? 2 : 1;
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-label={priority} className="prio-bars">
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={2 + i * 4.5}
          y={10 - i * 3.5}
          width={3}
          height={4 + i * 3.5}
          rx={1}
          fill={i < level ? 'currentColor' : 'var(--bar-off)'}
        />
      ))}
    </svg>
  );
}
