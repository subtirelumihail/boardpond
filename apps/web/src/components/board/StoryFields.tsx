import { useState } from 'react';
import { Check, ChevronDown, Layers, Pencil, Plus, Tag } from 'lucide-react';
import {
  LABEL_COLORS,
  PRIORITIES,
  sortByOrder,
  STORY_TYPES,
  type Column,
  type Priority,
  type Project,
  type StoryType,
} from '@boardpond/core';
import { matches, MenuItem, MenuSearch, MenuSeparator, Popover } from '../ui/Popover';
import { PriorityIcon, TypeIcon } from '../ui/icons';
import { LabelChip } from '../ui/LabelChip';
import { actions, useAppShallow } from '../../store';
import { openProjectSettings } from '../../ui';

export function ColumnDot({ column }: { column: Column }) {
  return <span className={`col-dot kind-${column.kind}`} />;
}

export function StatusPicker({ project, value, onChange }: { project: Project; value: string; onChange: (id: string) => void }) {
  const current = project.columns.find((c) => c.id === value) ?? project.columns[0];
  return (
    <Popover
      width={200}
      trigger={({ toggle, ref }) => (
        <button ref={ref} className="field-btn" onClick={toggle} type="button">
          <ColumnDot column={current} />
          {current.name}
          <ChevronDown size={13} className="field-caret" />
        </button>
      )}
    >
      {(close) =>
        project.columns.map((c) => (
          <MenuItem key={c.id} icon={<ColumnDot column={c} />} checked={c.id === value} right={c.id === value ? <Check size={14} /> : null} onClick={() => { onChange(c.id); close(); }}>
            {c.name}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

export function TypePicker({ value, onChange }: { value: StoryType; onChange: (t: StoryType) => void }) {
  const current = STORY_TYPES.find((t) => t.value === value)!;
  return (
    <Popover
      width={180}
      trigger={({ toggle, ref }) => (
        <button ref={ref} className="field-btn" onClick={toggle} type="button">
          <TypeIcon type={value} />
          {current.label}
          <ChevronDown size={13} className="field-caret" />
        </button>
      )}
    >
      {(close) =>
        STORY_TYPES.map((t) => (
          <MenuItem key={t.value} icon={<TypeIcon type={t.value} />} right={t.value === value ? <Check size={14} /> : null} onClick={() => { onChange(t.value); close(); }}>
            {t.label}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

export function PriorityPicker({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  const current = PRIORITIES.find((p) => p.value === value)!;
  return (
    <Popover
      width={180}
      trigger={({ toggle, ref }) => (
        <button ref={ref} className="field-btn" onClick={toggle} type="button">
          <PriorityIcon priority={value} />
          {current.label}
          <ChevronDown size={13} className="field-caret" />
        </button>
      )}
    >
      {(close) =>
        PRIORITIES.map((p) => (
          <MenuItem key={p.value} icon={<PriorityIcon priority={p.value} />} right={p.value === value ? <Check size={14} /> : null} onClick={() => { onChange(p.value); close(); }}>
            {p.label}
          </MenuItem>
        ))
      }
    </Popover>
  );
}

/** Multi-select labels with search and inline "create label". */
export function LabelPicker({ project, value, onChange }: { project: Project; value: string[]; onChange: (ids: string[]) => void }) {
  const [q, setQ] = useState('');
  const selected = project.labels.filter((l) => value.includes(l.id));
  const matches = project.labels.filter((l) => l.name.toLowerCase().includes(q.trim().toLowerCase()));
  const exact = project.labels.some((l) => l.name.toLowerCase() === q.trim().toLowerCase());
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const create = () => {
    const name = q.trim();
    if (!name) return;
    const label = actions().addLabel(project.id, { name, color: LABEL_COLORS[project.labels.length % LABEL_COLORS.length] });
    onChange([...value, label.id]);
    setQ('');
  };
  return (
    <div className="label-field">
      {selected.map((l) => (
        <LabelChip key={l.id} label={l} onRemove={() => toggle(l.id)} />
      ))}
      <Popover
        width={240}
        trigger={({ toggle: t, ref }) => (
          <button ref={ref} className="field-btn subtle" onClick={t} type="button">
            {selected.length ? <Plus size={13} /> : <><Tag size={13} /> Add label</>}
          </button>
        )}
      >
        {(close) => (<>
        <div className="popover-search">
          <input
            autoFocus
            placeholder="Search or create label…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (matches.length === 1 && q.trim()) toggle(matches[0].id);
                else if (!exact) create();
              }
            }}
          />
        </div>
        <div className="menu-scroll">
          {matches.map((l) => (
            <MenuItem
              key={l.id}
              icon={<span className="label-dot" style={{ background: l.color }} />}
              right={value.includes(l.id) ? <Check size={14} /> : null}
              onClick={() => toggle(l.id)}
            >
              {l.name}
            </MenuItem>
          ))}
          {q.trim() && !exact && (
            <MenuItem icon={<Plus size={14} />} onClick={create}>
              Create “{q.trim()}”
            </MenuItem>
          )}
          {!matches.length && !q.trim() && <div className="menu-empty">No labels yet. Type to create one.</div>}
        </div>
        <MenuSeparator />
        <MenuItem icon={<Pencil size={14} />} onClick={() => { close(); openProjectSettings(project.id, 'labels'); }}>
          Edit labels
        </MenuItem>
        </>)}
      </Popover>
    </div>
  );
}

export function EpicSwatch({ color }: { color?: string }) {
  return <span className={'epic-swatch' + (color ? '' : ' empty')} style={color ? { background: color } : undefined} />;
}

export function EpicPicker({ projectId, value, onChange }: { projectId: string; value: string | null; onChange: (id: string | null) => void }) {
  const epics = useAppShallow((s) => sortByOrder(s.data.epics.filter((e) => e.projectId === projectId)));
  const current = epics.find((e) => e.id === value);
  return (
    <Popover
      width={250}
      trigger={({ toggle, ref }) => (
        <button ref={ref} className={'field-btn' + (current ? '' : ' subtle')} onClick={toggle} type="button">
          {current ? <EpicSwatch color={current.color} /> : <Layers size={13} />}
          {current ? current.name : 'No epic'}
          <ChevronDown size={13} className="field-caret" />
        </button>
      )}
    >
      {(close) => <EpicPickerMenu projectId={projectId} epics={epics} value={value} onChange={(id) => { onChange(id); close(); }} />}
    </Popover>
  );
}

function EpicPickerMenu({
  projectId,
  epics,
  value,
  onChange,
}: {
  projectId: string;
  epics: { id: string; name: string; color: string }[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const [q, setQ] = useState('');
  const shown = epics.filter((e) => matches(e.name, q));
  return (
    <>
      <MenuSearch value={q} onChange={setQ} placeholder="Search epics…" onEnter={() => shown.length === 1 && onChange(shown[0].id)} />
      <div className="menu-scroll">
        {!q.trim() && (
          <MenuItem icon={<EpicSwatch />} right={!value ? <Check size={14} /> : null} onClick={() => onChange(null)}>
            No epic
          </MenuItem>
        )}
        {shown.map((e) => (
          <MenuItem key={e.id} icon={<EpicSwatch color={e.color} />} right={e.id === value ? <Check size={14} /> : null} onClick={() => onChange(e.id)}>
            {e.name}
          </MenuItem>
        ))}
        {q.trim() && !shown.length && <div className="menu-empty">No epics match “{q.trim()}”.</div>}
      </div>
      <MenuSeparator />
      <NewEpicInline projectId={projectId} initialName={q} onCreated={onChange} />
    </>
  );
}

function NewEpicInline({ projectId, onCreated, initialName = '' }: { projectId: string; onCreated: (id: string) => void; initialName?: string }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  if (!editing)
    return (
      <MenuItem icon={<Plus size={14} />} onClick={() => { setName(initialName.trim()); setEditing(true); }}>
        {initialName.trim() ? `Create epic “${initialName.trim()}”…` : 'New epic…'}
      </MenuItem>
    );
  return (
    <div className="popover-search">
      <input
        autoFocus
        placeholder="Epic name, then Enter"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim()) {
            e.preventDefault();
            onCreated(actions().createEpic(projectId, { name }).id);
          }
        }}
      />
    </div>
  );
}
