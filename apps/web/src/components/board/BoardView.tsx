import { useEffect, useMemo, useRef, useState } from 'react';
import {
  closestCorners,
  pointerWithin,
  MeasuringStrategy,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type CollisionDetection,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Archive, ArrowDownUp, Columns3, CornerLeftUp, FoldHorizontal, Inbox, List, MoreHorizontal, Plus, Settings2 } from 'lucide-react';
import { filterStories, groupWithParents, isSorted, orderBetween, sortByOrder, sortColumnStories, storyKey, type Column, type Project, type Story } from '@boardpond/core';
import { actions, useApp, useAppShallow } from '../../store';
import { handleStoryClick, openProjectSettings, useFilters, useUi } from '../../ui';
import { contextMenu, openContextMenu } from '../ui/ContextMenu';
import { addColumnAt, columnMenu, sortLabel, sortMenu } from './columnActions';
import { toast } from '../ui/Toast';
import { ArchiveView } from './ArchiveView';
import { BacklogView, backlogColumns, boardColumns } from './BacklogView';
import { createStoryOnBoard, storyContextMenu } from './storyActions';
import { SelectionBar } from './SelectionBar';
import { EpicTag } from './StoryCard';
import { cx, formatDue } from '../../lib/format';
import { FilterBar } from './FilterBar';
import { SortableStoryCard, StoryCardBody } from './StoryCard';
import { ColumnDot } from './StoryFields';
import { PriorityIcon, TypeIcon } from '../ui/icons';

export function BoardView({ project }: { project: Project }) {
  const allStories = useAppShallow((s) => s.data.stories.filter((st) => st.projectId === project.id && !st.archivedAt));
  const archivedCount = useApp((s) => s.data.stories.filter((st) => st.projectId === project.id && st.archivedAt).length);
  const view = useApp((s) => s.data.settings.boardView);
  const backlogIds = useMemo(() => new Set(backlogColumns(project).map((c) => c.id)), [project]);
  const backlogCount = allStories.filter((s) => backlogIds.has(s.columnId)).length;
  // The board and list leave backlog columns out: those stories live on the Backlog page.
  const boardProject = useMemo(() => ({ ...project, columns: boardColumns(project) }), [project]);
  const filters = useFilters(project.id);
  const revealed = useUi((s) => s.revealedStoryIds);
  const visible = useMemo(() => {
    const shown = filterStories(allStories, project, filters);
    const extra = allStories.filter((s) => revealed.includes(s.id) && !shown.includes(s));
    return extra.length ? [...shown, ...extra] : shown;
  }, [allStories, project, filters, revealed]);

  return (
    <div className="page-inner">
      <header className="page-header" data-tauri-drag-region>
        <div className="page-title" data-tauri-drag-region>
          <h1>{view === 'backlog' ? 'Backlog' : view === 'archive' ? 'Archived' : 'Board'}</h1>
        </div>
        <div className="page-actions">
          <div className="segmented">
            <button className={cx(view === 'backlog' && 'active')} onClick={() => actions().updateSettings({ boardView: 'backlog' })} title="Backlog">
              <Inbox size={15} /> Backlog{backlogCount ? <span className="seg-count">{backlogCount}</span> : null}
            </button>
            <button className={cx(view === 'board' && 'active')} onClick={() => actions().updateSettings({ boardView: 'board' })} title="Board">
              <Columns3 size={15} /> Board
            </button>
            <button className={cx(view === 'list' && 'active')} onClick={() => actions().updateSettings({ boardView: 'list' })} title="List">
              <List size={15} /> List
            </button>
            <button className={cx(view === 'archive' && 'active')} onClick={() => actions().updateSettings({ boardView: 'archive' })} title="Archived stories">
              <Archive size={15} /> Archived{archivedCount ? <span className="seg-count">{archivedCount}</span> : null}
            </button>
          </div>
          <button className="icon-btn bordered" title="Project settings" onClick={() => openProjectSettings(project.id)}>
            <Settings2 size={16} />
          </button>
          <button className="btn primary" onClick={() => useUi.setState({ newStory: {} })} title={`New story (N)`}>
            <Plus size={15} /> New story
          </button>
        </div>
      </header>

      {view === 'archive' ? (
        <ArchiveView project={project} />
      ) : (
        <>
          <FilterBar project={project} total={allStories.length} shown={visible.length} />
          <VisibleOrder project={view === 'backlog' ? { ...project, columns: backlogColumns(project) } : boardProject} stories={visible} />
          {view === 'backlog' ? (
            <BacklogView project={project} stories={visible.filter((s) => backlogIds.has(s.columnId))} />
          ) : view === 'board' ? (
            <Kanban project={project} columns={boardProject.columns} stories={visible.filter((s) => !backlogIds.has(s.columnId))} />
          ) : (
            <ListView project={boardProject} stories={visible.filter((s) => !backlogIds.has(s.columnId))} />
          )}
          <SelectionBar />
        </>
      )}
    </div>
  );
}

/** Publishes the on-screen order of stories (for shift-click ranges and select-all) and prunes stale selection. */
function VisibleOrder({ project, stories }: { project: Project; stories: Story[] }) {
  useEffect(() => {
    const ids: string[] = [];
    for (const c of project.columns) for (const s of groupWithParents(sortColumnStories(stories.filter((x) => x.columnId === c.id), c.sort))) ids.push(s.id);
    const visible = new Set(ids);
    const sel = useUi.getState().selectedStoryIds;
    const kept = sel.filter((id) => visible.has(id));
    useUi.setState({ visibleStoryIds: ids, ...(kept.length !== sel.length ? { selectedStoryIds: kept } : {}) });
  }, [project.columns, stories]);
  useEffect(() => () => useUi.setState({ visibleStoryIds: [], selectedStoryIds: [] }), [project.id]);
  return null;
}

/* --------------------------------- Kanban -------------------------------- */

type Items = Record<string, string[]>;

function Kanban({ project, columns, stories }: { project: Project; columns: Column[]; stories: Story[] }) {
  const byId = useMemo(() => new Map(stories.map((s) => [s.id, s])), [stories]);
  const base = useMemo<Items>(() => {
    const items: Items = {};
    for (const c of columns) items[c.id] = sortColumnStories(stories.filter((s) => s.columnId === c.id), c.sort).map((s) => s.id);
    for (const s of stories) if (!items[s.columnId]) (items[s.columnId] ??= []).push(s.id);
    // Sub tasks sit right under their parent when they share a column.
    for (const k of Object.keys(items)) items[k] = groupWithParents(items[k].map((id) => byId.get(id)!)).map((s) => s.id);
    return items;
  }, [columns, stories, byId]);

  const [dragItems, setDragItems] = useState<Items | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  /** A collapsed column opens while a card is dragged over it, and closes again after the drop. */
  const [peekId, setPeekId] = useState<string | null>(null);
  const items = dragItems ?? base;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  // Next to full-size cards, a narrow collapsed column never wins "closest corners". So: when the pointer is
  // over a collapsed column, that column is the target (it then opens), and while it's open the cards in it
  // decide where the card goes, until the pointer leaves it.
  const collapsedIds = useMemo(() => new Set(columns.filter((c) => c.collapsed).map((c) => c.id)), [columns]);
  const collision = useMemo<CollisionDetection>(
    () => (args) => {
      const hit = pointerWithin(args).find((c) => collapsedIds.has(String(c.id)));
      if (!hit) return closestCorners(args);
      const colId = String(hit.id);
      const inside = new Set(itemsRef.current[colId] ?? []);
      const cards = closestCorners({ ...args, droppableContainers: args.droppableContainers.filter((d) => inside.has(String(d.id))) });
      return cards.length ? cards : [hit];
    },
    [collapsedIds],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  const findContainer = (id: string, src: Items) => (id in src ? id : Object.keys(src).find((k) => src[k].includes(id)));

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    setDragItems(base);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || !dragItems) return;
    const from = findContainer(String(active.id), dragItems);
    const to = findContainer(String(over.id), dragItems);
    const overCol = to ? columns.find((c) => c.id === to) : undefined;
    if (overCol?.collapsed) setPeekId(overCol.id);
    else if (to && to !== peekId) setPeekId(null);
    if (!from || !to || from === to) return;
    setDragItems((prev) => {
      if (!prev) return prev;
      const src = prev[from].filter((x) => x !== active.id);
      const dst = [...prev[to]];
      const overIdx = dst.indexOf(String(over.id));
      const idx = overIdx >= 0 ? overIdx : dst.length;
      dst.splice(idx, 0, String(active.id));
      return { ...prev, [from]: src, [to]: dst };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const id = String(active.id);
    const current = dragItems;
    setActiveId(null);
    setDragItems(null);
    setPeekId(null);
    if (!over || !current) return;
    const col = findContainer(id, current);
    const overCol = findContainer(String(over.id), current);
    if (!col || !overCol) return;
    let list = current[col];
    if (col === overCol) {
      const oldIdx = list.indexOf(id);
      const newIdx = list.indexOf(String(over.id));
      if (newIdx >= 0 && oldIdx !== newIdx) list = arrayMove(list, oldIdx, newIdx);
    }
    // A sorted column decides the order itself: a story dropped in goes where the sort puts it.
    const target = columns.find((c) => c.id === col);
    if (target && isSorted(target.sort)) {
      const moving = [id, ...(useUi.getState().selectedStoryIds.includes(id) ? useUi.getState().selectedStoryIds.filter((x) => x !== id) : [])];
      const changing = moving.filter((m) => byId.get(m) && byId.get(m)!.columnId !== col);
      if (!changing.length) {
        if (list.join() !== base[col]?.join())
          toast(`“${target.name}” is sorted by ${sortLabel(target)}. Choose Sort by → Manual to order it by hand.`);
        return;
      }
      // Keep a sensible manual order for later (end of the column).
      let end = Math.max(0, ...stories.filter((s) => s.columnId === col).map((s) => s.order));
      for (const m of changing) actions().updateStory(m, { columnId: col, order: (end += 1000) });
      return;
    }
    const idx = list.indexOf(id);
    const prev = byId.get(list[idx - 1]);
    const next = byId.get(list[idx + 1]);
    const story = byId.get(id);
    if (!story) return;
    const order = orderBetween(prev?.order, next?.order);
    // Dragging a selected card carries the rest of the selection along, right after it.
    const selected = useUi.getState().selectedStoryIds;
    const others = selected.includes(id) ? sortByOrder(stories.filter((s) => selected.includes(s.id) && s.id !== id)) : [];
    if (!others.length) {
      if (story.columnId === col && list.join() === base[col]?.join()) return; // nothing changed
      actions().updateStory(id, { columnId: col, order });
      return;
    }
    const upper = next && !others.some((o) => o.id === next.id) ? next.order : order + 1000 * (others.length + 1);
    const step = (upper - order) / (others.length + 1);
    actions().updateStory(id, { columnId: col, order });
    others.forEach((o, i) => actions().updateStory(o.id, { columnId: col, order: order + step * (i + 1) }));
  };

  const selectedCount = useUi((s) => (activeId && s.selectedStoryIds.includes(activeId) ? s.selectedStoryIds.length : 1));

  const activeStory = activeId ? byId.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      // A column opening mid-drag moves everything: measure while dragging.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => { setActiveId(null); setDragItems(null); setPeekId(null); }}
    >
      <div className="board" onClick={(e) => e.target === e.currentTarget && useUi.setState({ selectedStoryIds: [], openStoryId: null })}>
        {columns.map((col) => (
          <BoardColumn key={col.id} column={col} project={project} ids={items[col.id] ?? []} byId={byId} peek={peekId === col.id} />
        ))}
        <AddColumn project={project} />
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.22,1,0.36,1)' }}>
        {activeStory ? <StoryCardBody story={activeStory} project={project} overlay count={selectedCount} /> : null}
      </DragOverlay>
    </DndContext>
  );
}

function BoardColumn({ column, project, ids, byId, peek }: { column: Column; project: Project; ids: string[]; byId: Map<string, Story>; peek?: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id });
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');

  const add = () => {
    if (title.trim()) createStoryOnBoard(project.id, { title, columnId: column.id }, { inheritFilters: true });
    setTitle('');
  };

  if (column.collapsed && !peek)
    return (
      // Still a drop target: drop a card on the strip to move it into the column.
      <section
        ref={setNodeRef}
        className={cx('column', 'collapsed', isOver && 'over')}
        onClick={() => actions().updateColumn(project.id, column.id, { collapsed: false })}
        title={`${column.name}: ${ids.length} ${ids.length === 1 ? 'story' : 'stories'}. Click to expand`}
        {...contextMenu(() => columnMenu(project, column.id))}
      >
        <ColumnDot column={column} />
        <span className="column-count">{ids.length}</span>
        <span className="column-vname">{column.name}</span>
      </section>
    );

  return (
    <section ref={peek ? setNodeRef : undefined} className={cx('column', isOver && 'over', peek && 'peek')}>
      <div className="column-header" {...contextMenu(() => columnMenu(project, column.id))}>
        <ColumnDot column={column} />
        <ColumnName project={project} column={column} />
        {isSorted(column.sort) && (
          <button
            className="column-sort"
            title={`Sorted by ${sortLabel(column)}. Click to change`}
            onClick={(e) => openContextMenu(e.currentTarget, sortMenu(project, column))}
          >
            <ArrowDownUp size={12} />
            {sortLabel(column).replace(' (reversed)', '')}
            {column.sort?.reverse && <span aria-label="reversed">↑</span>}
          </button>
        )}
        <span className="column-count">{ids.length}</span>
        <button
          className="icon-btn sm column-fold"
          onClick={() => actions().updateColumn(project.id, column.id, { collapsed: true })}
          title="Collapse column"
          aria-label={`Collapse ${column.name}`}
        >
          <FoldHorizontal size={14} />
        </button>
        <button
          className="icon-btn sm column-more"
          onClick={(e) => openContextMenu(e.currentTarget, columnMenu(project, column.id))}
          aria-label={`${column.name} options`}
        >
          <MoreHorizontal size={15} />
        </button>
        <button className="icon-btn sm" onClick={() => setAdding(true)} aria-label={`Add story to ${column.name}`}>
          <Plus size={15} />
        </button>
      </div>
      <SortableContext id={column.id} items={ids} strategy={verticalListSortingStrategy}>
        <div ref={peek ? undefined : setNodeRef} className="column-body">
          {ids.map((id, i) => {
            const s = byId.get(id);
            if (!s) return null;
            const nested = !!s.parentId && ids.includes(s.parentId);
            const last = nested && byId.get(ids[i + 1] ?? '')?.parentId !== s.parentId;
            return <SortableStoryCard key={id} story={s} project={project} done={column.kind === 'done'} nested={nested} lastChild={last} />;
          })}
          {adding ? (
            <div className="quick-add">
              <textarea
                autoFocus
                rows={2}
                placeholder="Story title… (Enter to add, Esc to close)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => { add(); setAdding(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); add(); }
                  if (e.key === 'Escape') { setTitle(''); setAdding(false); }
                }}
              />
            </div>
          ) : (
            <button className="column-add" onClick={() => setAdding(true)}>
              <Plus size={14} /> Add story
            </button>
          )}
        </div>
      </SortableContext>
    </section>
  );
}

/** Column title: double-click (or "Rename" in the menu) to edit inline. */
function ColumnName({ project, column }: { project: Project; column: Column }) {
  const renaming = useUi((s) => s.renamingColumnId === column.id);
  const [value, setValue] = useState(column.name);
  useEffect(() => setValue(column.name), [column.name, renaming]);
  const done = (save: boolean) => {
    if (save && value.trim() && value.trim() !== column.name) actions().updateColumn(project.id, column.id, { name: value.trim() });
    useUi.setState({ renamingColumnId: null });
  };
  if (!renaming)
    return (
      <span className="column-name" onDoubleClick={() => useUi.setState({ renamingColumnId: column.id })} title="Double-click to rename">
        {column.name}
      </span>
    );
  return (
    <input
      className="column-name-input"
      autoFocus
      value={value}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => done(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) done(true);
        if (e.key === 'Escape') { e.stopPropagation(); done(false); }
      }}
    />
  );
}

function AddColumn({ project }: { project: Project }) {
  return (
    <button className="column-ghost" onClick={() => addColumnAt(project, project.columns.length)}>
      <Plus size={15} /> Add column
    </button>
  );
}

/* ---------------------------------- List --------------------------------- */

function ListView({ project, stories }: { project: Project; stories: Story[] }) {
  const openId = useUi((s) => s.openStoryId);
  const selected = useUi((s) => s.selectedStoryIds);
  const epics = useApp((s) => s.data.epics);
  const allStories = useApp((s) => s.data.stories);
  return (
    <div className="list-view">
      {project.columns.map((col) => {
        const rows = groupWithParents(sortColumnStories(stories.filter((s) => s.columnId === col.id), col.sort));
        const inGroup = new Set(rows.map((r) => r.id));
        return (
          <section key={col.id} className="list-group">
            <div className="list-group-header">
              <ColumnDot column={col} />
              <span>{col.name}</span>
              <span className="column-count">{rows.length}</span>
              <button className="icon-btn sm" onClick={() => useUi.setState({ newStory: { columnId: col.id } })} aria-label="Add story">
                <Plus size={14} />
              </button>
            </div>
            {rows.length === 0 && <div className="list-empty">No stories</div>}
            {rows.map((s, i) => {
              const nested = !!s.parentId && inGroup.has(s.parentId);
              const lastChild = nested && rows[i + 1]?.parentId !== s.parentId;
              const labels = project.labels.filter((l) => s.labelIds.includes(l.id));
              const due = s.dueDate ? formatDue(s.dueDate) : null;
              return (
                <button
                  key={s.id}
                  className={cx('list-row', nested && 'nested', lastChild && 'last-child', openId === s.id && 'open', selected.includes(s.id) && 'selected', col.kind === 'done' && 'done')}
                  onClick={(e) => handleStoryClick(e, s.id)}
                  {...contextMenu(() => storyContextMenu(s.id, { selectable: true }))}
                >
                  <PriorityIcon priority={s.priority} />
                  <span className="story-key">{storyKey(project, s)}</span>
                  <TypeIcon type={s.type} size={13} />
                  <span className="list-title">
                    {nested && <span className="tree-elbow" aria-hidden />}
                    {s.parentId && !nested && (() => {
                      const parent = allStories.find((x) => x.id === s.parentId);
                      return parent ? (
                        <span className="list-parent" title={`Sub task of ${storyKey(project, parent)} ${parent.title}`}>
                          <CornerLeftUp size={11} />
                          {storyKey(project, parent)}
                        </span>
                      ) : null;
                    })()}
                    {s.title}
                  </span>
                  <span className="list-labels">
                    {(() => {
                      const epic = s.epicId ? epics.find((e) => e.id === s.epicId) : undefined;
                      return epic ? <EpicTag epic={epic} /> : null;
                    })()}
                    {labels.map((l) => (
                      <span key={l.id} className="label-chip sm" style={{ ['--label' as string]: l.color }}>
                        <span className="label-dot" />
                        {l.name}
                      </span>
                    ))}
                  </span>
                  <span className={cx('due', due && col.kind !== 'done' && due.tone)}>{due?.text ?? ''}</span>
                </button>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
