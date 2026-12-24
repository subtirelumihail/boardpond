import type { ReactNode } from 'react';
import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import { actions, useApp } from '../../store';

/**
 * The list beside Notes and Epics. It can be collapsed to a thin rail to give the page more room;
 * the choice is remembered (one setting for both pages).
 */
export function SplitList({ title, newLabel, onNew, children }: { title: string; newLabel: string; onNew: () => void; children: ReactNode }) {
  const collapsed = useApp((s) => !!s.data.settings.listCollapsed);
  const toggle = () => actions().updateSettings({ listCollapsed: !collapsed });
  if (collapsed)
    return (
      <div className="split-list collapsed">
        <button className="icon-btn" onClick={toggle} title={`Show the ${title.toLowerCase()} list`} aria-label={`Show the ${title.toLowerCase()} list`}>
          <PanelLeftOpen size={16} />
        </button>
        <button className="icon-btn" onClick={onNew} title={newLabel} aria-label={newLabel}>
          <Plus size={16} />
        </button>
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
