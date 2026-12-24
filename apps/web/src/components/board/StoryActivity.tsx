import { useEffect, useRef, useState } from 'react';
import { Bot, Pencil, Puzzle, Terminal, Trash2, User } from 'lucide-react';
import { actorName, type Actor, type Comment, type HistoryChange, type HistoryEntry, type Story } from '@boardpond/core';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import { actions, useAppShallow } from '../../store';
import { markdownToBlocks } from '../../lib/markdown';
import { editorSchema } from '../references';
import { useResolvedTheme } from '../../theme';
import { cx, relativeTime } from '../../lib/format';

/** Small avatar for whoever made a change: you, an AI agent, the command line or a plugin. */
function ActorIcon({ actor }: { actor: Actor }) {
  const Icon = actor.kind === 'agent' ? Bot : actor.kind === 'cli' ? Terminal : actor.kind === 'plugin' ? Puzzle : User;
  return (
    <span className={cx('actor-icon', `actor-${actor.kind}`)} title={actor.kind === 'agent' ? 'AI agent' : undefined}>
      <Icon size={13} />
    </span>
  );
}

const FIELD: Record<HistoryChange['field'], string> = {
  title: 'title',
  description: 'description',
  column: 'status',
  type: 'type',
  priority: 'priority',
  labels: 'labels',
  epic: 'epic',
  due: 'due date',
  parent: 'parent',
  attachments: 'attachments',
};

function Value({ v }: { v: string | null | undefined }) {
  return v ? <span className="history-value">{v}</span> : <span className="history-none">none</span>;
}

function HistoryText({ entry }: { entry: HistoryEntry }) {
  if (entry.action === 'created') return <>created the story</>;
  if (entry.action === 'archived') return <>archived the story</>;
  if (entry.action === 'restored') return <>restored the story</>;
  return (
    <>
      {entry.changes.map((c, i) => (
        <span key={c.field} className="history-change">
          {i > 0 && ', '}
          {c.field === 'description' ? (
            'edited the description'
          ) : c.field === 'column' ? (
            <>
              moved it from <Value v={c.from} /> to <Value v={c.to} />
            </>
          ) : (
            <>
              changed {FIELD[c.field]} from <Value v={c.from} /> to <Value v={c.to} />
            </>
          )}
        </span>
      ))}
    </>
  );
}

/** A comment's Markdown, shown like a description (headings, lists, code, links, story/epic/note chips). */
function CommentMarkdown({ text }: { text: string }) {
  const theme = useResolvedTheme();
  const editor = useCreateBlockNote({ schema: editorSchema, initialContent: markdownToBlocks(text) as never }, [text]);
  return (
    <BlockNoteView editor={editor} editable={false} theme={theme} formattingToolbar={false} sideMenu={false} slashMenu={false} className="bn-host comment-text" />
  );
}

function CommentItem({ comment }: { comment: Comment }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(comment.text);
  const a = actions();
  const save = () => {
    if (text.trim()) a.updateComment(comment.id, text);
    else setText(comment.text);
    setEditing(false);
  };
  return (
    <div className="activity-item comment">
      <ActorIcon actor={comment.author} />
      <div className="activity-body">
        <div className="activity-head">
          <span className="activity-who">{actorName(comment.author)}</span>
          <span className="activity-when" title={new Date(comment.createdAt).toLocaleString()}>
            {relativeTime(comment.createdAt)}
            {comment.updatedAt !== comment.createdAt && ' · edited'}
          </span>
          <span className="activity-tools">
            {comment.author.kind === 'user' && !comment.author.name && !editing && (
              <button className="icon-btn sm" title="Edit" aria-label="Edit comment" onClick={() => setEditing(true)}>
                <Pencil size={12} />
              </button>
            )}
            <button className="icon-btn sm" title="Delete" aria-label="Delete comment" onClick={() => a.deleteComment(comment.id)}>
              <Trash2 size={12} />
            </button>
          </span>
        </div>
        {editing ? (
          <CommentBox value={text} onChange={setText} onSubmit={save} onCancel={() => (setText(comment.text), setEditing(false))} submitLabel="Save" autoFocus editing />
        ) : (
          <CommentMarkdown text={comment.text} />
        )}
      </div>
    </div>
  );
}

function CommentBox(props: { value: string; onChange: (v: string) => void; onSubmit: () => void; onCancel: () => void; submitLabel: string; autoFocus?: boolean; editing?: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(!!props.autoFocus);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = Math.max(38, el.scrollHeight) + 'px';
  }, [props.value]);
  return (
    <div className="comment-box">
      <textarea
        ref={ref}
        rows={1}
        autoFocus={props.autoFocus}
        placeholder="Add a comment… (Markdown works)"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            props.onSubmit();
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            props.onCancel();
            if (!props.editing) ref.current?.blur();
          }
        }}
      />
      {(props.editing || focused || props.value.trim()) && (
        // Keep the focus in the box on mousedown, or the buttons would hide before the click lands.
        <div className="comment-box-actions" onMouseDown={(e) => e.preventDefault()}>
          <button className="btn primary sm" disabled={!props.value.trim()} onClick={props.onSubmit}>
            {props.submitLabel}
          </button>
          <button
            className="btn ghost sm"
            onClick={() => {
              props.onCancel();
              if (!props.editing) ref.current?.blur();
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/** "Activity" section of the story panel: comments, and the story's history (who changed what, including AI agents). */
export function StoryActivity({ story }: { story: Story }) {
  const comments = useAppShallow((s) => s.data.comments.filter((c) => c.storyId === story.id));
  const history = useAppShallow((s) => s.data.history.filter((h) => h.storyId === story.id));
  const [tab, setTab] = useState<'comments' | 'history'>('comments');
  const [draft, setDraft] = useState('');

  const add = () => {
    if (!draft.trim()) return;
    actions().addComment(story.id, draft);
    setDraft('');
  };

  const sortedComments = [...comments].sort((a, b) => a.createdAt - b.createdAt);
  const newestFirst = [...history].reverse();

  return (
    <div className="activity">
      <div className="activity-tabs">
        <div className="section-label">Activity</div>
        <div className="segmented sm">
          <button className={cx(tab === 'comments' && 'active')} onClick={() => setTab('comments')}>
            Comments{comments.length > 0 && <span className="seg-count">{comments.length}</span>}
          </button>
          <button className={cx(tab === 'history' && 'active')} onClick={() => setTab('history')}>
            History
          </button>
        </div>
      </div>

      {tab === 'comments' ? (
        <>
          {sortedComments.map((c) => (
            <CommentItem key={c.id} comment={c} />
          ))}
          <CommentBox value={draft} onChange={setDraft} onSubmit={add} onCancel={() => setDraft('')} submitLabel="Comment" />
        </>
      ) : newestFirst.length ? (
        newestFirst.map((h) => (
          <div key={h.id} className="activity-item history">
            <ActorIcon actor={h.actor} />
            <div className="activity-body">
              <span className="activity-who">{actorName(h.actor)}</span> <HistoryText entry={h} />
              <span className="activity-when" title={new Date(h.updatedAt ?? h.at).toLocaleString()}>
                {' · '}
                {relativeTime(h.updatedAt ?? h.at)}
              </span>
            </div>
          </div>
        ))
      ) : (
        <div className="activity-empty">No changes recorded yet. Changes made from now on show here, with who made them.</div>
      )}
    </div>
  );
}
