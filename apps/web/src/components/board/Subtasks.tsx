import { useState } from 'react';
import { Check, ChevronDown, Plus, Unlink, X } from 'lucide-react';
import { storyKey, subtaskProgress, subtasksOf, type Project, type Story } from '@boardpond/core';
import { actions, useAppShallow } from '../../store';
import { handleStoryClick, useUi } from '../../ui';
import { cx } from '../../lib/format';
import { MenuItem, MenuSeparator, Popover } from '../ui/Popover';
import { contextMenu } from '../ui/ContextMenu';
import { toast } from '../ui/Toast';
import { ProgressBar } from '../epics/ProgressBar';
import { storyContextMenu } from './storyActions';
import { ColumnDot } from './StoryFields';
import { PriorityIcon, TypeIcon } from '../ui/icons';

/** Jira-style status lozenge; click to move the story to another column. */
function StatusLozenge({ project, story }: { project: Project; story: Story }) {
  const col = project.columns.find((c) => c.id === story.columnId);
  if (story.archivedAt) return <span className="lozenge kind-archived">Archived</span>;
  return (
    <Popover
      width={200}
      align="end"
      trigger={({ toggle, ref }) => (
        <button
          ref={ref}
          className={cx('lozenge', `kind-${col?.kind ?? 'todo'}`)}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          title="Change status"
        >
          {col?.name ?? 'Unknown'}
          <ChevronDown size={11} strokeWidth={2.5} />
        </button>
      )}
    >
      {(close) =>
        project.columns.map((c) => (
          <MenuItem
            key={c.id}
            icon={<ColumnDot column={c} />}
            right={c.id === story.columnId ? <Check size={14} /> : null}
            onClick={() => {
              if (c.id !== story.columnId) actions().moveStory(story.id, c.id, Number.MAX_SAFE_INTEGER);
              close();
            }}
          >
            {c.name}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

/** "Sub tasks" section of the story panel, laid out like Jira's child issues: progress, a table, inline create. */
export function Subtasks({ story, project }: { story: Story; project: Project }) {
  const stories = useAppShallow((s) => s.data.stories.filter((x) => x.projectId === project.id));
  const openStoryId = useUi((s) => s.openStoryId);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const a = actions();

  const subs = subtasksOf(stories, story.id, project);
  const progress = subtaskProgress(stories, story.id, project);

  const add = () => {
    if (title.trim()) {
      const todo = project.columns.find((c) => c.kind === 'todo') ?? project.columns[0];
      a.createStory(project.id, { title, parentId: story.id, columnId: todo.id });
    }
    setTitle('');
  };

  return (
    <div className="subtasks">
      <div className="subtasks-head">
        <div className="section-label">Sub tasks</div>
        <button className="icon-btn sm" onClick={() => setAdding(true)} title="Add sub task" aria-label="Add sub task">
          <Plus size={15} />
        </button>
      </div>
      {subs.length > 0 && (
        <div className="subtasks-progress">
          <ProgressBar progress={progress} color="#30a46c" compact />
          <span className="subtasks-pct">{progress.percent}% done</span>
        </div>
      )}
      {(subs.length > 0 || adding) && (
        <div className="subtask-table">
          {subs.map((s) => {
            const col = project.columns.find((c) => c.id === s.columnId);
            const done = col?.kind === 'done';
            return (
              <div
                key={s.id}
                className={cx('subtask-row', openStoryId === s.id && 'open', done && 'done', !!s.archivedAt && 'archived')}
                onClick={(e) => handleStoryClick(e, s.id)}
                {...contextMenu(() => storyContextMenu(s.id))}
              >
                <span className="subtask-type" title={s.type}><TypeIcon type={s.type} size={14} /></span>
                <span className="subtask-key">{storyKey(project, s)}</span>
                <span className="subtask-title">{s.title}</span>
                <span className="subtask-prio" title={`Priority: ${s.priority}`}>
                  {s.priority !== 'none' && <PriorityIcon priority={s.priority} />}
                </span>
                {/* Popover clicks bubble through React's tree: keep them from opening the row. */}
                <span className="subtask-status" onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
                  <StatusLozenge project={project} story={s} />
                </span>
                <button
                  className="icon-btn sm subtask-unlink"
                  title="Detach (keep as a normal story)"
                  onClick={(e) => {
                    e.stopPropagation();
                    a.setStoryParent(s.id, null);
                  }}
                >
                  <Unlink size={13} />
                </button>
              </div>
            );
          })}
          {adding && (
            <div className="subtask-row adding">
              <Plus size={14} className="muted" />
              <input
                autoFocus
                placeholder="What needs to be done? (Enter to add)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => {
                  add();
                  setAdding(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') add();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setTitle('');
                    setAdding(false);
                  }
                }}
              />
            </div>
          )}
        </div>
      )}
      {!subs.length && !adding && (
        <button className="subtasks-empty" onClick={() => setAdding(true)}>
          <Plus size={14} /> Add a sub task
        </button>
      )}
    </div>
  );
}

/** Breadcrumb in the panel header of a sub task: parent key, then the sub task's own key (like Jira). */
export function ParentCrumb({ story, project }: { story: Story; project: Project }) {
  const parent = useAppShallow((s) => s.data.stories.find((x) => x.id === story.parentId));
  if (!parent) return null;
  return (
    <>
      <button
        className="crumb-parent"
        onClick={() => useUi.setState({ openStoryId: parent.id, selectedStoryIds: [] })}
        title={`Open parent: ${parent.title}`}
      >
        <TypeIcon type={parent.type} size={13} />
        {storyKey(project, parent)}
      </button>
      <span className="crumb-sep">/</span>
    </>
  );
}

/** Field in the story properties: pick or clear the parent story. */
export function ParentPicker({ story, project }: { story: Story; project: Project }) {
  const stories = useAppShallow((s) => s.data.stories.filter((x) => x.projectId === project.id));
  const [q, setQ] = useState('');
  const a = actions();
  const parent = stories.find((x) => x.id === story.parentId);
  const hasSubtasks = stories.some((x) => x.parentId === story.id);
  const t = q.trim().toLowerCase();
  const candidates = stories
    .filter((x) => x.id !== story.id && !x.parentId && !x.archivedAt)
    .filter((x) => !t || `${storyKey(project, x)} ${x.title}`.toLowerCase().includes(t))
    .slice(0, 50);

  const pick = (parentId: string | null) => {
    const problem = a.setStoryParent(story.id, parentId);
    if (problem) toast(problem, 'error');
  };

  if (hasSubtasks) return <span className="field-btn muted static">Has sub tasks</span>;

  return (
    <Popover
      width={300}
      trigger={({ toggle, ref }) => (
        <button ref={ref} className="field-btn" onClick={toggle}>
          {parent ? (
            <>
              <span className="story-key">{storyKey(project, parent)}</span> <span className="ellipsis">{parent.title}</span>
            </>
          ) : (
            <span className="muted">None</span>
          )}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="popover-search">
            <input autoFocus placeholder="Make it a sub task of…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="menu-scroll">
            {candidates.map((x) => (
              <MenuItem key={x.id} right={<span className="story-key">{storyKey(project, x)}</span>} onClick={() => { pick(x.id); close(); }}>
                {x.title}
              </MenuItem>
            ))}
            {!candidates.length && <div className="menu-empty">No matching stories.</div>}
          </div>
          {parent && (
            <>
              <MenuSeparator />
              <MenuItem icon={<X size={14} />} onClick={() => { pick(null); close(); }}>
                Remove parent
              </MenuItem>
            </>
          )}
        </>
      )}
    </Popover>
  );
}
