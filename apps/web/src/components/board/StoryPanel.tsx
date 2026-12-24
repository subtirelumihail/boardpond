import { useEffect, useRef, useState } from 'react';
import { Archive, ArchiveRestore, Copy, CopyPlus, FolderInput, MoreHorizontal, Trash2, X, Check } from 'lucide-react';
import { storyKey } from '@boardpond/core';
import { actions, useApp } from '../../store';
import { useUi } from '../../ui';
import { cx } from '../../lib/format';
import { EpicPicker, LabelPicker, PriorityPicker, StatusPicker, TypePicker } from './StoryFields';
import { RichTextEditor } from '../RichTextEditor';
import { StoryAttachments } from './StoryAttachments';
import { archiveStories, deleteStoriesWithConfirm, duplicateStories, duplicateToMenu, restoreStories } from './storyActions';
import { openContextMenu } from '../ui/ContextMenu';
import { modKey } from '../../platform/env';
import { DateInput } from '../ui/DateInput';
import { ParentCrumb, ParentPicker, Subtasks } from './Subtasks';
import { StoryActivity } from './StoryActivity';
import { PluginStoryFields } from '../ProjectBadges';

function useAutosize(ref: React.RefObject<HTMLTextAreaElement | null>, value: string) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = el.scrollHeight + 'px';
  }, [ref, value]);
}

export function StoryPanel({ floating }: { floating?: boolean }) {
  const id = useUi((s) => s.openStoryId);
  const exists = useApp((s) => !!s.data.stories.find((x) => x.id === id));
  const close = () => useUi.setState({ openStoryId: null });

  useEffect(() => {
    if (!id) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('.popover, .modal-backdrop, .ctx-menu')) return;
      const t = e.target as HTMLElement;
      if (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable) t.blur();
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id]);

  if (!id || !exists) return null;
  return <StoryPanelInner key={id} storyId={id} onClose={close} floating={floating} />;
}

function StoryPanelInner({ storyId, onClose, floating }: { storyId: string; onClose: () => void; floating?: boolean }) {
  const story = useApp((s) => s.data.stories.find((x) => x.id === storyId))!;
  const project = useApp((s) => s.data.projects.find((p) => p.id === story.projectId))!;
  const [title, setTitle] = useState(story.title);
  const [copied, setCopied] = useState(false);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  useAutosize(titleRef, title);

  const a = actions();
  const update = (patch: Parameters<typeof a.updateStory>[1]) => a.updateStory(story.id, patch);
  const key = storyKey(project, story);

  useEffect(() => {
    const t = setTimeout(() => {
      if (title.trim() && title !== story.title) update({ title: title.trim() });
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title]);

  const copyKey = async () => {
    await navigator.clipboard?.writeText(key).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <aside className={cx('story-panel', floating && 'floating')} aria-label={`Story ${key}`}>
      <div className="panel-header">
        <div className="panel-crumbs">
          <span className="project-swatch xs" style={{ background: project.color }} />
          {story.parentId && <ParentCrumb story={story} project={project} />}
          <button className="story-key-btn" onClick={copyKey} title="Copy ID">
            {key}
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
        <div className="panel-actions">
          <button
            className="icon-btn"
            aria-label="More"
            onClick={(e) =>
              openContextMenu(e.currentTarget, [
                { label: 'Duplicate', icon: <CopyPlus size={14} />, hint: `${modKey} D`, onSelect: () => void duplicateStories([story.id]) },
                { label: 'Duplicate to', icon: <FolderInput size={14} />, submenu: duplicateToMenu([story.id]) },
                { type: 'separator' },
                story.archivedAt
                  ? { label: 'Restore to board', icon: <ArchiveRestore size={14} />, onSelect: () => restoreStories([story.id]) }
                  : { label: 'Archive story', icon: <Archive size={14} />, onSelect: () => archiveStories([story.id]) },
                { label: 'Delete story', icon: <Trash2 size={14} />, danger: true, onSelect: () => void deleteStoriesWithConfirm([story.id]) },
              ])
            }
          >
            <MoreHorizontal size={16} />
          </button>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="panel-scroll">
        {story.archivedAt && (
          <div className="archived-banner">
            <Archive size={14} />
            <span>Archived {new Date(story.archivedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
            <button className="btn sm" onClick={() => restoreStories([story.id])}>
              <ArchiveRestore size={13} /> Restore
            </button>
          </div>
        )}
        <textarea
          ref={titleRef}
          className="panel-title"
          value={title}
          rows={1}
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
          onBlur={() => (title.trim() ? update({ title: title.trim() }) : setTitle(story.title))}
          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
        />

        <div className="props">
          <span className="prop-label">Status</span>
          <StatusPicker project={project} value={story.columnId} onChange={(columnId) => a.moveStory(story.id, columnId, Number.MAX_SAFE_INTEGER)} />
          <span className="prop-label">Epic</span>
          <EpicPicker projectId={project.id} value={story.epicId} onChange={(epicId) => update({ epicId })} />
          <span className="prop-label">Parent</span>
          <ParentPicker story={story} project={project} />
          <span className="prop-label">Type</span>
          <TypePicker value={story.type} onChange={(type) => update({ type })} />
          <span className="prop-label">Priority</span>
          <PriorityPicker value={story.priority} onChange={(priority) => update({ priority })} />
          <span className="prop-label">Labels</span>
          <LabelPicker project={project} value={story.labelIds} onChange={(labelIds) => update({ labelIds })} />
          <span className="prop-label">Due date</span>
          <DateInput value={story.dueDate} onChange={(dueDate) => update({ dueDate })} placeholder="No due date" />
          <PluginStoryFields storyId={story.id} />
        </div>

        <div className="section-label">Description</div>
        <RichTextEditor selfId={story.id} docKey={story.id} value={story.description} onChange={(description) => update({ description })} confirm />

        <StoryAttachments story={story} />

        {!story.parentId && <Subtasks story={story} project={project} />}

        <StoryActivity story={story} />

        <div className="panel-meta">
          Created {new Date(story.createdAt).toLocaleString()} · Updated {new Date(story.updatedAt).toLocaleString()}
        </div>
      </div>
    </aside>
  );
}
