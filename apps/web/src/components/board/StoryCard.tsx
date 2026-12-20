import { memo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarDays, AlignLeft, Check, CornerLeftUp, MoreHorizontal, Paperclip } from 'lucide-react';
import { storyKey, subtaskProgress, type Epic, type Project, type Story } from '@boardpond/core';
import { PriorityIcon, TypeIcon } from '../ui/icons';
import { cx, formatDue } from '../../lib/format';
import { handleStoryClick, useUi } from '../../ui';
import { useApp, useAppShallow } from '../../store';
import { contextMenu, openContextMenu } from '../ui/ContextMenu';
import { storyContextMenu } from './storyActions';

interface CardProps {
  story: Story;
  project: Project;
  overlay?: boolean;
  done?: boolean;
  count?: number;
  /** Shown under its parent in the same column: compact, no parent chip. */
  nested?: boolean;
  lastChild?: boolean;
}

export function EpicTag({ epic }: { epic: Epic }) {
  return (
    <span className="epic-tag" title={`Epic: ${epic.name}`}>
      <span className="epic-swatch" style={{ background: epic.color }} />
      {epic.name}
    </span>
  );
}

/** Small pie showing how many sub tasks are done. */
export function ProgressRing({ done, total, size = 13 }: { done: number; total: number; size?: number }) {
  const r = size / 2 - 1.5;
  const c = 2 * Math.PI * r;
  const f = total ? done / total : 0;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="progress-ring" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.28} strokeWidth={1.6} />
      {f > 0 && (
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"
          strokeDasharray={`${c * f} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      )}
    </svg>
  );
}

export const StoryCardBody = memo(function StoryCardBody({ story, project, overlay, done, count, nested }: CardProps) {
  const labels = project.labels.filter((l) => story.labelIds.includes(l.id));
  const epic = useApp((s) => (story.epicId ? s.data.epics.find((e) => e.id === story.epicId) : undefined));
  const due = story.dueDate ? formatDue(story.dueDate) : null;
  const parent = useAppShallow((s) => {
    const p = story.parentId && !nested ? s.data.stories.find((x) => x.id === story.parentId) : undefined;
    return p ? { key: storyKey(project, p), title: p.title } : null;
  });
  const subs = useAppShallow((s) => {
    const p = subtaskProgress(s.data.stories, story.id, project);
    return { total: p.total, done: p.done };
  });
  const open = useUi((s) => s.openStoryId === story.id);
  const selected = useUi((s) => s.selectedStoryIds.includes(story.id));
  return (
    <div className={cx('card', nested && 'nested', overlay && 'overlay', open && 'open', selected && 'selected', done && 'done')}>
      {selected && (
        <span className="card-check">
          <Check size={11} strokeWidth={3} />
        </span>
      )}
      {overlay && count && count > 1 ? <span className="card-count">{count}</span> : null}
      <div className="card-top">
        <span className="story-key">{storyKey(project, story)}</span>
        <span className="card-top-right">
          {story.priority !== 'none' && (
            <span className="card-prio" title={`Priority: ${story.priority}`}>
              <PriorityIcon priority={story.priority} />
            </span>
          )}
          {!overlay && (
            <button
              className="icon-btn sm card-more"
              aria-label="Story actions"
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                openContextMenu(e.currentTarget, storyContextMenu(story.id, { selectable: true }));
              }}
            >
              <MoreHorizontal size={15} />
            </button>
          )}
        </span>
      </div>
      <div className="card-title">{story.title}</div>
      {labels.length > 0 && (
        <div className="card-labels">
          {labels.map((l) => (
            <span key={l.id} className="label-chip sm" style={{ ['--label' as string]: l.color }}>
              <span className="label-dot" />
              {l.name}
            </span>
          ))}
        </div>
      )}
      <div className="card-meta">
        <span className="card-type" title={story.type}>
          <TypeIcon type={story.type} size={13} />
        </span>
        {parent && (
          <span className="card-parent" title={`Sub task of ${parent.key}: ${parent.title}`}>
            <CornerLeftUp size={11} />
            {parent.key}
          </span>
        )}
        {epic && <EpicTag epic={epic} />}
        {subs.total > 0 && (
          <span className={cx('card-subtasks', subs.done === subs.total && 'complete')} title={`${subs.done} of ${subs.total} sub tasks done`}>
            <ProgressRing done={subs.done} total={subs.total} />
            {subs.done}/{subs.total}
          </span>
        )}
        {story.description.text.trim() && <AlignLeft size={13} className="muted" aria-label="Has description" />}
        {(story.attachments?.length ?? 0) > 0 && (
          <span className="card-attachments" title={`${story.attachments.length} attachment${story.attachments.length === 1 ? '' : 's'}`}>
            <Paperclip size={12} />
            {story.attachments.length}
          </span>
        )}
        {due && (
          <span className={cx('due', !done && due.tone)}>
            <CalendarDays size={12} />
            {due.text}
          </span>
        )}
      </div>
    </div>
  );
});

export function SortableStoryCard({ story, project, done, nested, lastChild }: CardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging, active } = useSortable({ id: story.id });
  // While a selected card is dragged, the rest of the selection is shown as "coming along".
  const carried = useUi((s) => !!active && s.selectedStoryIds.includes(String(active.id)) && s.selectedStoryIds.includes(story.id));
  const dimmed = isDragging || carried;
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx('card-wrap', nested && 'nested', lastChild && 'last-child', dimmed && 'dragging')}
      {...attributes}
      {...listeners}
      onClick={(e) => handleStoryClick(e, story.id)}
      {...contextMenu(() => storyContextMenu(story.id, { selectable: true }))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') useUi.setState({ openStoryId: story.id, selectedStoryIds: [] });
        listeners?.onKeyDown?.(e);
      }}
    >
      <StoryCardBody story={story} project={project} done={done} nested={nested} />
    </div>
  );
}
