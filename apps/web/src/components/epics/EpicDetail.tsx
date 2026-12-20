import { useMemo, useState } from 'react';
import { CalendarClock, CalendarDays, Columns3, Link2, MoreHorizontal, Plus, Trash2, X } from 'lucide-react';
import { epicProgress, PROJECT_COLORS, sortByOrder, storyKey, type Epic, type Project, type Story } from '@boardpond/core';
import { actions, useAppShallow } from '../../store';
import { handleStoryClick, useUi } from '../../ui';
import { cx, formatDue } from '../../lib/format';
import { DateInput } from '../ui/DateInput';
import { MenuItem, MenuSeparator, Popover } from '../ui/Popover';
import { ColorSwatches } from '../ui/LabelChip';
import { PriorityIcon } from '../ui/icons';
import { contextMenu } from '../ui/ContextMenu';
import { RichTextEditor } from '../RichTextEditor';
import { storyContextMenu } from '../board/storyActions';
import { ProgressBar } from './ProgressBar';
import { deleteEpicWithConfirm, showEpicOnBoard } from './epicActions';

export function EpicDetail({ epic, project }: { epic: Epic; project: Project }) {
  const stories = useAppShallow((s) => s.data.stories.filter((st) => st.projectId === project.id));
  const [name, setName] = useState(epic.name);
  const [adding, setAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const openStoryId = useUi((s) => s.openStoryId);
  const a = actions();

  const progress = epicProgress(epic, stories, project);
  const epicStories = useMemo(() => {
    const colIdx = new Map(project.columns.map((c, i) => [c.id, i]));
    return sortByOrder(stories.filter((s) => s.epicId === epic.id)).sort((x, y) => (colIdx.get(x.columnId) ?? 0) - (colIdx.get(y.columnId) ?? 0));
  }, [stories, epic.id, project.columns]);
  const unassigned = stories.filter((s) => !s.epicId && !s.archivedAt);
  const due = epic.dueDate ? formatDue(epic.dueDate) : null;
  const complete = progress.total > 0 && progress.done === progress.total;

  const commitName = () => (name.trim() ? a.updateEpic(epic.id, { name: name.trim() }) : setName(epic.name));

  const addStory = () => {
    if (newTitle.trim()) {
      const todo = project.columns.find((c) => c.kind === 'todo') ?? project.columns[0];
      a.createStory(project.id, { title: newTitle, epicId: epic.id, columnId: todo.id });
    }
    setNewTitle('');
  };

  return (
    <div className="note-editor">
      <div className="note-toolbar">
        <span className="muted small">Epic · {project.name}</span>
        <span className="spacer" />
        <button className="btn ghost sm" onClick={() => showEpicOnBoard(epic)}>
          <Columns3 size={14} /> Show on board
        </button>
        <Popover
          align="end"
          width={200}
          trigger={({ toggle, ref }) => (
            <button ref={ref} className="icon-btn" onClick={toggle} aria-label="Epic options">
              <MoreHorizontal size={16} />
            </button>
          )}
        >
          {(close) => (
            <MenuItem icon={<Trash2 size={14} />} danger onClick={() => { close(); void deleteEpicWithConfirm(epic); }}>
              Delete epic
            </MenuItem>
          )}
        </Popover>
      </div>

      <div className="note-scroll">
        <div className="epic-content">
          <div className="epic-title-row">
            <Popover
              width={210}
              trigger={({ toggle, ref }) => (
                <button ref={ref} className="epic-color-btn" style={{ background: epic.color }} onClick={toggle} aria-label="Epic color" />
              )}
            >
              <ColorSwatches colors={PROJECT_COLORS} value={epic.color} onChange={(color) => a.updateEpic(epic.id, { color })} />
            </Popover>
            <input
              className="epic-title"
              value={name}
              placeholder="Epic name"
              onChange={(e) => setName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </div>

          <div className="props epic-props">
            <span className="prop-label">Start date</span>
            <DateField icon={<CalendarDays size={14} />} value={epic.startDate} onChange={(startDate) => a.updateEpic(epic.id, { startDate })} />
            <span className="prop-label">Deadline</span>
            <div className="date-field">
              <DateField icon={<CalendarClock size={14} />} value={epic.dueDate} onChange={(dueDate) => a.updateEpic(epic.id, { dueDate })} />
              {due && <span className={cx('due-pill', complete ? 'complete' : due.tone)}>{complete ? 'Completed' : due.tone === 'overdue' ? 'Overdue' : due.text}</span>}
            </div>
          </div>

          <div className="epic-progress-card">
            <div className="epic-progress-head">
              <span className="epic-percent">{progress.percent}%</span>
              <span className="muted">
                {progress.done} of {progress.total} {progress.total === 1 ? 'story' : 'stories'} done
                {progress.inProgress ? ` · ${progress.inProgress} in progress` : ''}
              </span>
            </div>
            <ProgressBar progress={progress} color={epic.color} />
          </div>

          <div className="section-label">Description</div>
          <RichTextEditor selfId={epic.id} docKey={epic.id} value={epic.description} onChange={(description) => a.updateEpic(epic.id, { description })} placeholder="Describe the goal and scope of this epic…" confirm />

          <div className="epic-stories-head">
            <div className="section-label">Stories · {epicStories.length}</div>
            <div className="epic-stories-actions">
              <Popover
                width={300}
                align="end"
                trigger={({ toggle, ref }) => (
                  <button ref={ref} className="btn ghost sm" onClick={toggle}>
                    <Link2 size={14} /> Add existing
                  </button>
                )}
              >
                <AddExisting project={project} stories={unassigned} onPick={(id) => a.updateStory(id, { epicId: epic.id })} />
              </Popover>
              <button className="btn ghost sm" onClick={() => setAdding(true)}>
                <Plus size={14} /> New story
              </button>
            </div>
          </div>

          <div className="epic-stories">
            {epicStories.map((s) => {
              const col = project.columns.find((c) => c.id === s.columnId);
              return (
                <div
                  key={s.id}
                  className={cx('epic-story', openStoryId === s.id && 'open', col?.kind === 'done' && 'done', !!s.archivedAt && 'archived')}
                  onClick={(e) => handleStoryClick(e, s.id)}
                  {...contextMenu(() => storyContextMenu(s.id))}
                >
                  <span className={`col-dot kind-${col?.kind ?? 'todo'}`} title={col?.name} />
                  <span className="story-key">{storyKey(project, s)}</span>
                  <span className="list-title">{s.title}</span>
                  <span className="epic-story-status">{s.archivedAt ? 'Archived' : col?.name}</span>
                  <PriorityIcon priority={s.priority} />
                  <button
                    className="icon-btn sm epic-story-x"
                    title="Remove from epic"
                    onClick={(e) => {
                      e.stopPropagation();
                      a.updateStory(s.id, { epicId: null });
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })}
            {adding && (
              <div className="epic-story adding">
                <Plus size={14} className="muted" />
                <input
                  autoFocus
                  placeholder="Story title, then Enter"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onBlur={() => { addStory(); setAdding(false); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addStory();
                    if (e.key === 'Escape') { setNewTitle(''); setAdding(false); }
                  }}
                />
              </div>
            )}
            {!epicStories.length && !adding && <div className="list-empty">No stories yet. Add new or existing stories to track progress.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

function DateField({ value, onChange, icon }: { value: string | null; onChange: (v: string | null) => void; icon: React.ReactNode }) {
  return <DateInput value={value} onChange={onChange} icon={icon} placeholder="Not set" />;
}

function AddExisting({ project, stories, onPick }: { project: Project; stories: Story[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const list = stories.filter((s) => !t || `${storyKey(project, s)} ${s.title}`.toLowerCase().includes(t)).slice(0, 50);
  return (
    <>
      <div className="popover-search">
        <input autoFocus placeholder="Search stories without an epic…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="menu-scroll">
        {list.map((s) => (
          <MenuItem key={s.id} right={<span className="story-key">{storyKey(project, s)}</span>} onClick={() => onPick(s.id)}>
            {s.title}
          </MenuItem>
        ))}
        {!list.length && <div className="menu-empty">{stories.length ? 'No matches.' : 'Every story already has an epic.'}</div>}
      </div>
      <MenuSeparator />
      <div className="menu-empty">Click to add. The menu stays open so you can pick several.</div>
    </>
  );
}
