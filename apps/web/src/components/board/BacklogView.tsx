import { useEffect, useMemo, useState } from 'react';
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CornerLeftUp, GripVertical, Inbox, Plus } from 'lucide-react';
import { groupWithParents, orderBetween, sortByOrder, sortColumnStories, storyKey, type Column, type Project, type Story } from '@boardpond/core';
import { actions, useApp } from '../../store';
import { handleStoryClick, useUi } from '../../ui';
import { cx, formatDue } from '../../lib/format';
import { contextMenu } from '../ui/ContextMenu';
import { toast } from '../ui/Toast';
import { PriorityIcon, TypeIcon } from '../ui/icons';
import { EpicTag } from './StoryCard';
import { ColumnDot } from './StoryFields';
import { createStoryOnBoard, storyContextMenu } from './storyActions';

/** Columns shown on the board: everything except backlog-type columns, which have their own page. */
export function boardColumns(project: Project): Column[] {
  return project.columns.filter((c) => c.kind !== 'backlog');
}

export function backlogColumns(project: Project): Column[] {
  return project.columns.filter((c) => c.kind === 'backlog');
}

/** Move stories out of the backlog onto the board (to the bottom of the column), with undo. */
function sendTo(project: Project, ids: string[], column: Column) {
  const a = actions();
  const before = new Map(a.data.stories.filter((s) => ids.includes(s.id)).map((s) => [s.id, { columnId: s.columnId, order: s.order }]));
  a.moveStories(ids, column.id);
  const first = a.data.stories.find((s) => s.id === ids[0]);
  const what = ids.length === 1 && first ? storyKey(project, first) : `${ids.length} stories`;
  useUi.setState((s) => ({ selectedStoryIds: s.selectedStoryIds.filter((x) => !ids.includes(x)) }));
  toast(`${what} moved to ${column.name}`, 'info', {
    label: 'Undo',
    onClick: () => before.forEach((v, id) => actions().updateStory(id, v)),
  });
}

/**
 * The backlog as its own page: a ranked list of everything in the project's backlog column(s).
 * Drag to rank; send stories to any board column in one click.
 */
export function BacklogView({ project, stories }: { project: Project; stories: Story[] }) {
  const backlog = backlogColumns(project);
  const targets = boardColumns(project);

  if (!backlog.length)
    return (
      <div className="empty-state">
        <Inbox size={30} strokeWidth={1.5} />
        <h2>This project has no backlog</h2>
        <p>A backlog keeps ideas and later work off the board until you're ready to plan them.</p>
        <button className="btn primary" onClick={() => actions().addColumn(project.id, 'Backlog', 'backlog', 0)}>
          <Plus size={15} /> Add a backlog
        </button>
      </div>
    );

  return (
    <div className="backlog-scroll">
      <div className="backlog">
        {backlog.map((col) => (
          <BacklogSection
            key={col.id}
            project={project}
            column={col}
            showName={backlog.length > 1}
            stories={stories.filter((s) => s.columnId === col.id)}
            targets={targets}
          />
        ))}
      </div>
    </div>
  );
}

function BacklogSection({
  project,
  column,
  showName,
  stories,
  targets,
}: {
  project: Project;
  column: Column;
  showName: boolean;
  stories: Story[];
  targets: Column[];
}) {
  const ordered = useMemo(() => groupWithParents(sortColumnStories(stories, column.sort)), [stories, column.sort]);
  const [items, setItems] = useState<string[] | null>(null);
  const ids = items ?? ordered.map((s) => s.id);
  const byId = useMemo(() => new Map(stories.map((s) => [s.id, s])), [stories]);
  const [title, setTitle] = useState('');
  const selected = useUi((s) => s.selectedStoryIds);
  const selectedHere = selected.filter((id) => byId.has(id));

  useEffect(() => setItems(null), [stories]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const list = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setItems(list);
    const i = list.indexOf(String(active.id));
    actions().updateStory(String(active.id), { order: orderBetween(byId.get(list[i - 1])?.order, byId.get(list[i + 1])?.order) });
  };

  const add = () => {
    if (title.trim()) createStoryOnBoard(project.id, { title, columnId: column.id }, { inheritFilters: true });
    setTitle('');
  };

  return (
    <section className="backlog-section">
      <div className="backlog-head">
        <ColumnDot column={column} />
        <span className="backlog-name">{showName ? column.name : 'Backlog'}</span>
        <span className="column-count">{stories.length}</span>
        {selectedHere.length > 0 && (
          <span className="backlog-bulk">
            <span className="muted small">Move {selectedHere.length} selected to</span>
            {targets.map((t) => (
              <button key={t.id} className="move-chip" onClick={() => sendTo(project, selectedHere, t)}>
                <ColumnDot column={t} /> {t.name}
              </button>
            ))}
          </span>
        )}
      </div>

      <div className="backlog-add">
        <Plus size={15} className="muted" />
        <input
          placeholder="Add a story to the backlog… (Enter)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) add();
            if (e.key === 'Escape') (setTitle(''), e.currentTarget.blur());
          }}
        />
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="backlog-list">
            {ids.map((id) => {
              const s = byId.get(id);
              return s ? <BacklogRow key={id} story={s} project={project} targets={targets} nested={!!s.parentId && byId.has(s.parentId)} /> : null;
            })}
            {!stories.length && <div className="backlog-empty">Nothing in the backlog. Add ideas and later work here, then send them to the board when you're ready.</div>}
          </div>
        </SortableContext>
      </DndContext>
    </section>
  );
}

function BacklogRow({ story: s, project, targets, nested }: { story: Story; project: Project; targets: Column[]; nested: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id });
  const open = useUi((u) => u.openStoryId === s.id);
  const selected = useUi((u) => u.selectedStoryIds.includes(s.id));
  const epic = useApp((st) => (s.epicId ? st.data.epics.find((e) => e.id === s.epicId) : undefined));
  const parentKey = useApp((st) => {
    if (!s.parentId || nested) return null;
    const p = st.data.stories.find((x) => x.id === s.parentId);
    return p ? storyKey(project, p) : null;
  });
  const labels = project.labels.filter((l) => s.labelIds.includes(l.id));
  const due = s.dueDate ? formatDue(s.dueDate) : null;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cx('backlog-row', nested && 'nested', open && 'open', selected && 'selected', isDragging && 'dragging')}
      onClick={(e) => handleStoryClick(e, s.id)}
      {...contextMenu(() => storyContextMenu(s.id, { selectable: true }))}
    >
      <span className="backlog-grip" {...attributes} {...listeners} onClick={(e) => e.stopPropagation()} aria-label="Drag to rank">
        <GripVertical size={14} />
      </span>
      <TypeIcon type={s.type} size={14} />
      <span className="story-key">{storyKey(project, s)}</span>
      <span className="backlog-title">
        {nested && <span className="tree-elbow" aria-hidden />}
        {parentKey && (
          <span className="list-parent">
            <CornerLeftUp size={11} />
            {parentKey}
          </span>
        )}
        {s.title}
      </span>
      <span className="backlog-meta">
        {epic && <EpicTag epic={epic} />}
        {labels.map((l) => (
          <span key={l.id} className="label-chip sm" style={{ ['--label' as string]: l.color }}>
            <span className="label-dot" />
            {l.name}
          </span>
        ))}
        {due && <span className={cx('due', due.tone)}>{due.text}</span>}
        {s.priority !== 'none' && (
          <span className="card-prio" title={`Priority: ${s.priority}`}>
            <PriorityIcon priority={s.priority} />
          </span>
        )}
      </span>
      {/* One click to the board; clicks here must not open the story. */}
      <span className="backlog-move" onClick={(e) => e.stopPropagation()}>
        {targets.map((t) => (
          <button key={t.id} className="move-chip" title={`Move to ${t.name}`} onClick={() => sendTo(project, [s.id], t)}>
            <ColumnDot column={t} /> {t.name}
          </button>
        ))}
      </span>
    </div>
  );
}
