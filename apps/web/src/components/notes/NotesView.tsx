import { useEffect, useMemo, useState } from 'react';
import { FileText, Pin, Plus, Search } from 'lucide-react';
import type { Note, Project } from '@boardpond/core';
import { actions, useAppShallow } from '../../store';
import { useUi } from '../../ui';
import { cx, relativeTime } from '../../lib/format';
import { contextMenu } from '../ui/ContextMenu';
import { noteContextMenu } from '../../lib/noteActions';
import { NoteEditor } from './NoteEditor';
import { SplitList } from '../ui/SplitList';

export function NotesView({ project }: { project: Project }) {
  const notes = useAppShallow((s) =>
    s.data.notes.filter((n) => n.projectId === project.id).sort((a, b) => b.updatedAt - a.updatedAt),
  );
  const openId = useUi((s) => s.openNoteId);
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? notes.filter((n) => `${n.title} ${n.excerpt}`.toLowerCase().includes(t)) : notes;
  }, [notes, q]);
  const pinned = filtered.filter((n) => n.pinned);
  const others = filtered.filter((n) => !n.pinned);

  const current = notes.find((n) => n.id === openId);

  useEffect(() => {
    if (!current && notes.length) useUi.setState({ openNoteId: (notes.find((n) => n.pinned) ?? notes[0]).id });
  }, [current, notes]);

  const create = () => {
    const n = actions().createNote(project.id);
    useUi.setState({ openNoteId: n.id });
    setQ('');
  };

  const item = (n: Note) => (
    <button
      key={n.id}
      className={cx('note-item', n.id === current?.id && 'active')}
      onClick={() => useUi.setState({ openNoteId: n.id })}
      {...contextMenu(() => noteContextMenu(n, project))}
    >
      <div className="note-item-title">
        {n.pinned && <Pin size={11} className="pin-icon" />}
        {n.title || 'Untitled'}
      </div>
      <div className="note-item-excerpt">{n.excerpt || 'No content'}</div>
      <div className="note-item-date">{relativeTime(n.updatedAt)}</div>
    </button>
  );

  return (
    <div className="split">
      <SplitList
        title="Notes"
        newLabel="New note (N)"
        onNew={create}
        rail={[...notes.filter((n) => n.pinned), ...notes.filter((n) => !n.pinned)].map((n) => ({ id: n.id, title: n.title, active: n.id === current?.id, onSelect: () => useUi.setState({ openNoteId: n.id }) }))}
      >
        <div className="search notes-search">
          <Search size={14} />
          <input placeholder="Search notes…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="notes-items">
          {pinned.length > 0 && <div className="list-section">Pinned</div>}
          {pinned.map(item)}
          {pinned.length > 0 && others.length > 0 && <div className="list-section">Notes</div>}
          {others.map(item)}
          {notes.length > 0 && filtered.length === 0 && <div className="list-empty">No notes match “{q}”.</div>}
        </div>
      </SplitList>

      <div className="notes-main">
        {current ? (
          <NoteEditor key={current.id} note={current} project={project} />
        ) : (
          <div className="empty-state">
            <FileText size={28} strokeWidth={1.5} />
            <h2>No notes in {project.name} yet</h2>
            <p>Keep specs, meeting notes and ideas next to the board.</p>
            <button className="btn primary" onClick={create}>
              <Plus size={15} /> New note
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
