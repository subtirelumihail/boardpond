import { Archive, ArrowRightLeft, CopyPlus, Flag, FolderInput, Layers, Tag, Trash2, X } from 'lucide-react';
import { clearSelection, setSelection, useUi } from '../../ui';
import { openContextMenu } from '../ui/ContextMenu';
import { archiveStories, deleteStoriesWithConfirm, duplicateStories, duplicateToMenu, epicMenu, labelsMenu, moveMenu, priorityMenu } from './storyActions';
import { modKey } from '../../platform/env';

/** Floating action bar shown while stories are multi-selected. */
export function SelectionBar() {
  const ids = useUi((s) => s.selectedStoryIds);
  const visible = useUi((s) => s.visibleStoryIds);
  if (!ids.length) return null;
  const btn = (label: string, Icon: typeof Tag, build: (ids: string[]) => Parameters<typeof openContextMenu>[1]) => (
    <button className="selbar-btn" onClick={(e) => openContextMenu(e.currentTarget, build(ids))}>
      <Icon size={14} /> {label}
    </button>
  );
  return (
    <div className="selbar" role="toolbar" aria-label="Selection actions">
      <span className="selbar-count">
        <b>{ids.length}</b> selected
      </span>
      {ids.length < visible.length && (
        <button className="selbar-link" onClick={() => setSelection(visible)} title={`${modKey} A`}>
          Select all {visible.length}
        </button>
      )}
      <span className="selbar-sep" />
      {btn('Move', ArrowRightLeft, moveMenu)}
      {btn('Priority', Flag, priorityMenu)}
      {btn('Labels', Tag, labelsMenu)}
      {btn('Epic', Layers, epicMenu)}
      <button className="selbar-btn" onClick={() => duplicateStories(ids)} title={`Duplicate (${modKey} D)`}>
        <CopyPlus size={14} /> Duplicate
      </button>
      {btn('Duplicate to', FolderInput, duplicateToMenu)}
      <button className="selbar-btn" onClick={() => archiveStories(ids)}>
        <Archive size={14} /> Archive
      </button>
      <button className="selbar-btn danger" onClick={() => void deleteStoriesWithConfirm(ids)} title="Delete (⌫)">
        <Trash2 size={14} /> Delete
      </button>
      <span className="selbar-sep" />
      <button className="selbar-x" onClick={clearSelection} aria-label="Clear selection" title="Clear (Esc)">
        <X size={15} />
      </button>
    </div>
  );
}
