import { useState } from 'react';
import { EMPTY_RICH_TEXT, storyKey, type Priority, type RichText, type StoryType } from '@boardpond/core';
import { actions, useActiveProject } from '../../store';
import { createStoryOnBoard } from './storyActions';
import { modKey } from '../../platform/env';
import { useUi } from '../../ui';
import { Modal } from '../ui/Modal';
import { EpicPicker, LabelPicker, PriorityPicker, StatusPicker, TypePicker } from './StoryFields';
import { RichTextEditor } from '../RichTextEditor';

export function NewStoryDialog() {
  const req = useUi((s) => s.newStory);
  const project = useActiveProject();
  if (!req || !project) return null;
  return <Inner key={`${req.columnId}-${req.epicId}`} initialColumn={req.columnId} initialEpic={req.epicId} />;
}

function Inner({ initialColumn, initialEpic }: { initialColumn?: string; initialEpic?: string }) {
  const project = useActiveProject()!;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState<RichText>(EMPTY_RICH_TEXT);
  const [descKey, setDescKey] = useState(1);
  const [columnId, setColumnId] = useState(
    initialColumn ??
      // On the Backlog page new stories go to the backlog; elsewhere to the first To Do column.
      (project.columns.find((c) => c.kind === (actions().data.settings.boardView === 'backlog' ? 'backlog' : 'todo')) ?? project.columns[0]).id,
  );
  const [type, setType] = useState<StoryType>(project.defaultStoryType ?? 'task');
  const [priority, setPriority] = useState<Priority>('none');
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [epicId, setEpicId] = useState<string | null>(initialEpic ?? null);
  const [another, setAnother] = useState(false);
  const close = () => useUi.setState({ newStory: null });

  const submit = () => {
    if (!title.trim()) return;
    createStoryOnBoard(project.id, { title, description, columnId, type, priority, labelIds, epicId });
    if (another) {
      setTitle('');
      setDescription(EMPTY_RICH_TEXT);
      setDescKey((k) => k + 1);
    } else close();
  };

  return (
    <div
      onKeyDownCapture={(e) => {
        // ⌘/Ctrl+Enter creates the story from anywhere, including the description.
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          e.stopPropagation();
          submit();
        }
      }}
    >
    <Modal
      open
      onClose={close}
      width={620}
      title={
        <span className="new-story-title">
          <span className="project-swatch xs" style={{ background: project.color }} />
          {project.name}
          <span className="muted">› New story</span>
          <span className="story-key">{storyKey(project, { number: project.nextNumber })}</span>
        </span>
      }
      footer={
        <>
          <label className="check">
            <input type="checkbox" checked={another} onChange={(e) => setAnother(e.target.checked)} /> Create another
          </label>
          <span className="spacer" />
          <button className="btn" onClick={close}>Cancel</button>
          <button className="btn primary" disabled={!title.trim()} onClick={submit} title={`${modKey}+Enter`}>
            Create story <kbd className="btn-kbd">{modKey}↵</kbd>
          </button>
        </>
      }
    >
      <input
        className="title-input"
        autoFocus
        placeholder="Story title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && (e.preventDefault(), submit())}
      />
      <div className="field-row">
        <StatusPicker project={project} value={columnId} onChange={setColumnId} />
        <EpicPicker projectId={project.id} value={epicId} onChange={setEpicId} />
        <TypePicker value={type} onChange={setType} />
        <PriorityPicker value={priority} onChange={setPriority} />
        <LabelPicker project={project} value={labelIds} onChange={setLabelIds} />
      </div>
      <RichTextEditor docKey={`new-${descKey}`} value={description} onChange={setDescription} className="new-story-desc" immediate />
    </Modal>
    </div>
  );
}
