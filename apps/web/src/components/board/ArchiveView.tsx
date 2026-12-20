import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Search, Trash2 } from 'lucide-react';
import { storyKey, type Project } from '@boardpond/core';
import { useApp, useAppShallow } from '../../store';
import { useUi } from '../../ui';
import { cx, relativeTime } from '../../lib/format';
import { contextMenu } from '../ui/ContextMenu';
import { PriorityIcon, TypeIcon } from '../ui/icons';
import { EpicTag } from './StoryCard';
import { deleteStoriesWithConfirm, restoreStories, storyContextMenu } from './storyActions';

/** Every archived story of the project: search, open, restore or delete for good. */
export function ArchiveView({ project }: { project: Project }) {
  const archived = useAppShallow((s) =>
    s.data.stories.filter((st) => st.projectId === project.id && st.archivedAt).sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)),
  );
  const epics = useApp((s) => s.data.epics);
  const openId = useUi((s) => s.openStoryId);
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? archived.filter((s) => `${storyKey(project, s)} ${s.title} ${s.description.text}`.toLowerCase().includes(t)) : archived;
  }, [archived, q, project]);
  const ids = shown.map((s) => s.id);

  return (
    <>
      <div className="filter-bar">
        <div className="search">
          <Search size={14} />
          <input placeholder="Search archived stories…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <span className="spacer" />
        {shown.length > 0 && (
          <>
            <button className="btn sm" onClick={() => restoreStories(ids)}>
              <ArchiveRestore size={14} /> Restore {q.trim() ? 'matching' : 'all'} ({shown.length})
            </button>
            <button className="btn sm danger-outline" onClick={() => void deleteStoriesWithConfirm(ids)}>
              <Trash2 size={14} /> Delete {q.trim() ? 'matching' : 'all'}
            </button>
          </>
        )}
      </div>

      <div className="list-view">
        {archived.length === 0 ? (
          <div className="empty-state">
            <Archive size={28} strokeWidth={1.5} />
            <h2>Nothing archived</h2>
            <p>Archive finished stories from a column’s ••• menu or a story’s right-click menu to keep the board tidy.</p>
          </div>
        ) : (
          <section className="list-group">
            {shown.map((s) => {
              const col = project.columns.find((c) => c.id === s.columnId);
              const epic = s.epicId ? epics.find((e) => e.id === s.epicId) : undefined;
              return (
                <div
                  key={s.id}
                  className={cx('list-row archive-row', openId === s.id && 'open')}
                  onClick={() => useUi.setState({ openStoryId: s.id })}
                  {...contextMenu(() => storyContextMenu(s.id))}
                >
                  <PriorityIcon priority={s.priority} />
                  <span className="story-key">{storyKey(project, s)}</span>
                  <TypeIcon type={s.type} size={13} />
                  <span className="list-title">{s.title}</span>
                  <span className="list-labels">
                    {epic && <EpicTag epic={epic} />}
                    {col && (
                      <span className="archive-from">
                        <span className={`col-dot kind-${col.kind}`} /> {col.name}
                      </span>
                    )}
                  </span>
                  <span className="archive-when" title={new Date(s.archivedAt!).toLocaleString()}>
                    {relativeTime(s.archivedAt!)}
                  </span>
                  <span className="archive-actions">
                    <button className="btn ghost sm" onClick={(e) => { e.stopPropagation(); restoreStories([s.id]); }} title="Restore to board">
                      <ArchiveRestore size={14} /> Restore
                    </button>
                    <button className="icon-btn sm" onClick={(e) => { e.stopPropagation(); void deleteStoriesWithConfirm([s.id]); }} title="Delete permanently">
                      <Trash2 size={14} />
                    </button>
                  </span>
                </div>
              );
            })}
            {shown.length === 0 && <div className="list-empty">No archived stories match “{q}”.</div>}
          </section>
        )}
      </div>
    </>
  );
}
