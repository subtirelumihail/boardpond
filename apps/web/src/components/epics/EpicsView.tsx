import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Layers, Plus, Search } from 'lucide-react';
import { epicProgress, sortByOrder, type Epic, type Project, type Story } from '@boardpond/core';
import { actions, useAppShallow } from '../../store';
import { useUi } from '../../ui';
import { cx, formatDue } from '../../lib/format';
import { contextMenu } from '../ui/ContextMenu';
import { EpicDetail } from './EpicDetail';
import { epicContextMenu } from './epicActions';
import { ProgressBar } from './ProgressBar';

export function EpicsView({ project }: { project: Project }) {
  const epics = useAppShallow((s) => sortByOrder(s.data.epics.filter((e) => e.projectId === project.id)));
  const stories = useAppShallow((s) => s.data.stories.filter((st) => st.projectId === project.id));
  const openId = useUi((s) => s.openEpicId);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? epics.filter((e) => `${e.name} ${e.description.text}`.toLowerCase().includes(t)) : epics;
  }, [epics, q]);
  const current = epics.find((e) => e.id === openId);

  useEffect(() => {
    if (!current && epics.length) useUi.setState({ openEpicId: epics[0].id });
  }, [current, epics]);

  const create = () => {
    if (!name.trim()) return setCreating(false);
    const e = actions().createEpic(project.id, { name });
    useUi.setState({ openEpicId: e.id });
    setName('');
    setCreating(false);
  };

  return (
    <div className="split">
      <div className="split-list">
        <div className="notes-list-header">
          <h2 className="list-title-h">Epics</h2>
          <button className="icon-btn bordered" onClick={() => setCreating(true)} title="New epic (N)" aria-label="New epic">
            <Plus size={16} />
          </button>
        </div>
        <div className="search notes-search">
          <Search size={14} />
          <input placeholder="Search epics…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="notes-items">
          {creating && (
            <div className="epic-create">
              <input
                autoFocus
                className="input"
                placeholder="Epic name, then Enter"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onBlur={create}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') create();
                  if (e.key === 'Escape') { setName(''); setCreating(false); }
                }}
              />
            </div>
          )}
          {filtered.map((e) => (
            <EpicItem key={e.id} epic={e} stories={stories} project={project} active={e.id === current?.id} />
          ))}
          {epics.length > 0 && filtered.length === 0 && <div className="list-empty">No epics match “{q}”.</div>}
        </div>
      </div>

      <div className="notes-main">
        {current ? (
          <EpicDetail key={current.id} epic={current} project={project} />
        ) : (
          <div className="empty-state">
            <Layers size={28} strokeWidth={1.5} />
            <h2>No epics in {project.name} yet</h2>
            <p>Group stories into larger pieces of work, set a deadline and follow the progress.</p>
            <button className="btn primary" onClick={() => setCreating(true)}>
              <Plus size={15} /> New epic
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function EpicItem({ epic, stories, project, active }: { epic: Epic; stories: Story[]; project: Project; active: boolean }) {
  const p = epicProgress(epic, stories, project);
  const due = epic.dueDate ? formatDue(epic.dueDate) : null;
  const complete = p.total > 0 && p.done === p.total;
  return (
    <button
      className={cx('note-item epic-item', active && 'active')}
      onClick={() => useUi.setState({ openEpicId: epic.id })}
      {...contextMenu(() => epicContextMenu(epic))}
    >
      <div className="epic-item-top">
        <span className="epic-swatch" style={{ background: epic.color }} />
        <span className="note-item-title">{epic.name}</span>
      </div>
      <ProgressBar progress={p} color={epic.color} compact />
      <div className="epic-item-meta">
        <span>
          {p.done}/{p.total} done
        </span>
        {due && (
          <span className={cx('due', !complete && due.tone)}>
            <CalendarClock size={12} /> {due.text}
          </span>
        )}
      </div>
    </button>
  );
}
