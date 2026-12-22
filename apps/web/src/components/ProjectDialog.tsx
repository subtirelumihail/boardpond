import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { LABEL_COLORS, PROJECT_COLORS, sanitizeKey, suggestKey, type ColumnKind } from '@boardpond/core';
import { TypePicker } from './board/StoryFields';
import { actions, useApp } from '../store';
import { setView, useUi, type ProjectDialogTab } from '../ui';
import { Modal } from './ui/Modal';
import { ColorSwatches } from './ui/LabelChip';
import { Popover } from './ui/Popover';
import { confirmDialog } from './ui/Confirm';
import { cx } from '../lib/format';

const KIND_LABEL: Record<ColumnKind, string> = { backlog: 'Backlog', todo: 'To do', doing: 'In progress', done: 'Done' };

export function ProjectDialog() {
  const dialog = useUi((s) => s.projectDialog);
  const close = () => useUi.setState({ projectDialog: null });
  if (!dialog) return null;
  return dialog.mode === 'create' ? (
    <CreateProject onClose={close} />
  ) : (
    <EditProject key={`${dialog.projectId}-${dialog.tab}`} projectId={dialog.projectId} initialTab={dialog.tab ?? 'general'} onClose={close} />
  );
}

function CreateProject({ onClose }: { onClose: () => void }) {
  const projects = useApp((s) => s.data.projects);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [keyTouched, setKeyTouched] = useState(false);
  const [color, setColor] = useState(PROJECT_COLORS[projects.length % PROJECT_COLORS.length]);

  // Auto-suggest the key from the name until the user edits it.
  useEffect(() => {
    if (!keyTouched) setKey(name.trim() ? suggestKey(name, projects.map((p) => p.key)) : '');
  }, [name, keyTouched, projects]);

  const keyOk = !!key && actions().isKeyAvailable(key);
  const canCreate = name.trim() && keyOk;

  const submit = () => {
    if (!canCreate) return;
    actions().createProject({ name, key, color });
    setView('board');
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="New project"
      width={440}
      footer={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!canCreate} onClick={submit}>Create project</button>
        </>
      }
    >
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="form">
        <label className="form-row">
          <span className="form-label">Name</span>
          <input className="input" autoFocus placeholder="e.g. Website, Mobile App" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="form-row">
          <span className="form-label">Key</span>
          <div className="key-row">
            <input
              className={cx('input mono key-input', key && !keyOk && 'invalid')}
              placeholder="WEB"
              value={key}
              maxLength={6}
              onChange={(e) => { setKeyTouched(true); setKey(sanitizeKey(e.target.value)); }}
            />
            <span className="form-hint">
              {key && !keyOk ? 'This key is already used.' : <>Story IDs look like <b className="mono">{key || 'KEY'}-1</b>, <b className="mono">{key || 'KEY'}-2</b>…</>}
            </span>
          </div>
        </label>
        <div className="form-row">
          <span className="form-label">Color</span>
          <ColorSwatches colors={PROJECT_COLORS} value={color} onChange={setColor} />
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function EditProject({ projectId, initialTab, onClose }: { projectId: string; initialTab: ProjectDialogTab; onClose: () => void }) {
  const project = useApp((s) => s.data.projects.find((p) => p.id === projectId));
  const storyCount = useApp((s) => s.data.stories.filter((st) => st.projectId === projectId).length);
  const [tab, setTab] = useState<ProjectDialogTab>(initialTab);
  const stories = useApp((s) => s.data.stories);
  const [newLabelColor, setNewLabelColor] = useState<string | null>(null);
  const [name, setName] = useState(project?.name ?? '');
  const [key, setKey] = useState(project?.key ?? '');
  const [newLabel, setNewLabel] = useState('');
  const [newColumn, setNewColumn] = useState('');

  if (!project) return null;
  const a = actions();
  const keyOk = !!key && a.isKeyAvailable(key, project.id);

  const commitName = () => (name.trim() ? a.updateProject(project.id, { name }) : setName(project.name));
  const commitKey = () => (keyOk ? a.updateProject(project.id, { key }) : setKey(project.key));

  const remove = async () => {
    const ok = await confirmDialog({
      title: `Delete “${project.name}”?`,
      message: 'All stories and notes in this project will be permanently deleted. This cannot be undone.',
      confirmLabel: 'Delete project',
      danger: true,
    });
    if (ok) {
      a.deleteProject(project.id);
      onClose();
    }
  };

  return (
    <Modal open onClose={onClose} title="Project settings" width={520} footer={<button className="btn primary" onClick={onClose}>Done</button>}>
      <div className="tabs">
        {(['general', 'labels', 'columns'] as const).map((t) => (
          <button key={t} className={cx('tab', tab === t && 'active')} onClick={() => setTab(t)}>
            {t === 'general' ? 'General' : t === 'labels' ? `Labels (${project.labels.length})` : 'Columns'}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <div className="form">
          <label className="form-row">
            <span className="form-label">Name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={commitName} onKeyDown={(e) => e.key === 'Enter' && commitName()} />
          </label>
          <label className="form-row">
            <span className="form-label">Key</span>
            <div className="key-row">
              <input
                className={cx('input mono key-input', key && !keyOk && 'invalid')}
                value={key}
                maxLength={6}
                onChange={(e) => setKey(sanitizeKey(e.target.value))}
                onBlur={commitKey}
                onKeyDown={(e) => e.key === 'Enter' && commitKey()}
              />
              <span className="form-hint">
                {key && !keyOk ? 'This key is already used.' : `Changing the key renames all ${storyCount} story IDs. Numbers stay the same. Next: ${project.key}-${project.nextNumber}`}
              </span>
            </div>
          </label>
          <div className="form-row">
            <span className="form-label">Color</span>
            <ColorSwatches colors={PROJECT_COLORS} value={project.color} onChange={(color) => a.updateProject(project.id, { color })} />
          </div>
          <div className="form-row">
            <span className="form-label">Default story type</span>
            <div className="key-row">
              <TypePicker value={project.defaultStoryType ?? 'task'} onChange={(defaultStoryType) => a.updateProject(project.id, { defaultStoryType })} />
              <span className="form-hint">New stories start as this type. You can still change it on each story.</span>
            </div>
          </div>
          <div className="danger-zone">
            <div>
              <div className="danger-title">Delete project</div>
              <div className="form-hint">Removes the board, stories and notes.</div>
            </div>
            <button className="btn danger" onClick={remove}>Delete</button>
          </div>
        </div>
      )}

      {tab === 'labels' && (
        <div className="edit-list">
          <p className="form-hint tab-hint">Labels are shared by all stories in {project.name}. Click the color dot to change it.</p>
          {project.labels.map((l) => {
            const used = stories.filter((st) => st.projectId === project.id && st.labelIds.includes(l.id)).length;
            return (
              <div key={l.id} className="edit-row">
                <Popover
                  width={196}
                  trigger={({ toggle, ref }) => (
                    <button ref={ref} className="color-btn" style={{ background: l.color }} onClick={toggle} aria-label="Change color" />
                  )}
                >
                  <ColorSwatches colors={LABEL_COLORS} value={l.color} onChange={(color) => a.updateLabel(project.id, l.id, { color })} />
                </Popover>
                <input
                  className="input flat"
                  defaultValue={l.name}
                  onBlur={(e) => e.target.value.trim() && a.updateLabel(project.id, l.id, { name: e.target.value.trim() })}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
                <span className="usage">{used ? `${used} ${used === 1 ? 'story' : 'stories'}` : 'unused'}</span>
                <button
                  className="icon-btn"
                  onClick={async () => {
                    if (used) {
                      const ok = await confirmDialog({
                        title: `Delete label “${l.name}”?`,
                        message: `It will be removed from ${used} ${used === 1 ? 'story' : 'stories'}.`,
                        confirmLabel: 'Delete label',
                        danger: true,
                      });
                      if (!ok) return;
                    }
                    a.deleteLabel(project.id, l.id);
                  }}
                  aria-label="Delete label"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
          {!project.labels.length && <div className="list-empty">No labels yet.</div>}
          <form
            className="edit-row add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newLabel.trim()) return;
              a.addLabel(project.id, { name: newLabel, color: newLabelColor ?? LABEL_COLORS[project.labels.length % LABEL_COLORS.length] });
              setNewLabel('');
              setNewLabelColor(null);
            }}
          >
            <Popover
              width={196}
              trigger={({ toggle, ref }) => (
                <button
                  type="button"
                  ref={ref}
                  className="color-btn"
                  style={{ background: newLabelColor ?? LABEL_COLORS[project.labels.length % LABEL_COLORS.length] }}
                  onClick={toggle}
                  aria-label="New label color"
                />
              )}
            >
              <ColorSwatches colors={LABEL_COLORS} value={newLabelColor ?? ''} onChange={setNewLabelColor} />
            </Popover>
            <input className="input flat" autoFocus={initialTab === 'labels'} placeholder="New label name, then Enter" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
            <button type="submit" className="btn sm" disabled={!newLabel.trim()}>
              <Plus size={13} /> Add
            </button>
          </form>
        </div>
      )}

      {tab === 'columns' && (
        <div className="edit-list">
          {project.columns.map((c) => (
            <div key={c.id} className="edit-row">
              <span className={`col-dot kind-${c.kind}`} />
              <input className="input flat" defaultValue={c.name} onBlur={(e) => e.target.value.trim() && a.updateColumn(project.id, c.id, { name: e.target.value.trim() })} />
              <select className="select" value={c.kind} onChange={(e) => a.updateColumn(project.id, c.id, { kind: e.target.value as ColumnKind })}>
                {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button
                className="icon-btn"
                disabled={project.columns.length <= 1}
                onClick={async () => {
                  const ok = await confirmDialog({ title: `Delete column “${c.name}”?`, message: 'Stories in this column will move to another column.', confirmLabel: 'Delete', danger: true });
                  if (ok) a.deleteColumn(project.id, c.id);
                }}
                aria-label="Delete column"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <form
            className="edit-row add"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newColumn.trim()) return;
              a.addColumn(project.id, newColumn, 'todo', project.columns.length);
              setNewColumn('');
            }}
          >
            <Plus size={14} className="muted" />
            <input className="input flat" placeholder="Add a column (e.g. Review) and press Enter" value={newColumn} onChange={(e) => setNewColumn(e.target.value)} />
          </form>
        </div>
      )}
    </Modal>
  );
}
