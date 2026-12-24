import type { ReactNode } from 'react';
import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import { actions, useApp } from '../../store';
import { cx } from '../../lib/format';

/** One note or epic on the collapsed rail: its first letter (in the epic's colour), full name on hover. */
export interface RailItem {
  id: string;
  title: string;
  color?: string;
  active: boolean;
  onSelect(): void;
}

/**
 * The list beside Notes and Epics. It can be collapsed to a thin rail to give the page more room;
 * the choice is remembered (one setting for both pages).
 */
export function SplitList(props: {
  title: string;
  newLabel: string;
  onNew: () => void;
  /** New needs the list open (e.g. epics are named in the list). */
  newOpensList?: boolean;
  rail: RailItem[];
  children: ReactNode;
}) {
  const { title, newLabel, onNew, children } = props;
  const collapsed = useApp((s) => !!s.data.settings.listCollapsed);
  const toggle = () => actions().updateSettings({ listCollapsed: !collapsed });
  if (collapsed)
    return (
      <div className="split-list collapsed">
        <button className="icon-btn" onClick={toggle} title={`Show the ${title.toLowerCase()} list`} aria-label={`Show the ${title.toLowerCase()} list`}>
          <PanelLeftOpen size={16} />
        </button>
        <button
          className="icon-btn"
          onClick={() => {
            if (props.newOpensList) toggle();
            onNew();
          }}
          title={newLabel}
          aria-label={newLabel}
        >
          <Plus size={16} />
        </button>
        <div className="rail-items">
          {props.rail.map((it) => (
            <button
              key={it.id}
              className={cx('rail-item', it.active && 'active')}
              style={it.color ? { background: it.color, color: '#fff' } : undefined}
              onClick={it.onSelect}
              title={it.title || 'Untitled'}
              aria-label={it.title || 'Untitled'}
            >
              {(it.title.trim()[0] ?? '·').toUpperCase()}
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className="split-list">
      <div className="notes-list-header">
        <h2 className="list-title-h">{title}</h2>
        <button className="icon-btn" onClick={toggle} title="Hide this list" aria-label="Hide this list">
          <PanelLeftClose size={16} />
        </button>
        <button className="icon-btn bordered" onClick={onNew} title={newLabel} aria-label={newLabel}>
          <Plus size={16} />
        </button>
      </div>
      {children}
    </div>
  );
}
