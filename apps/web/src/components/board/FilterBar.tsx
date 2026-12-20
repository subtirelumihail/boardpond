import { Check, ChevronDown, Filter, Layers, Pencil, Search, X } from 'lucide-react';
import { hasActiveFilters, NO_EPIC, PRIORITIES, sortByOrder, STORY_TYPES, type Priority, type Project, type StoryType } from '@boardpond/core';
import { clearFilters, openProjectSettings, setFilters, useFilters } from '../../ui';
import { useAppShallow } from '../../store';
import { EpicSwatch } from './StoryFields';
import { matches, MenuItem, MenuSearch, MenuSeparator, Popover } from '../ui/Popover';
import { useState } from 'react';
import { PriorityIcon, TypeIcon } from '../ui/icons';
import { cx } from '../../lib/format';

function toggle<T>(arr: T[], v: T): T[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

export function FilterBar({ project, total, shown }: { project: Project; total: number; shown: number }) {
  const f = useFilters(project.id);
  const epics = useAppShallow((s) => sortByOrder(s.data.epics.filter((e) => e.projectId === project.id)));
  const active = hasActiveFilters(f);

  return (
    <div className="filter-bar">
      <div className="search">
        <Search size={14} />
        <input
          id="board-search"
          placeholder="Search stories…"
          value={f.search}
          onChange={(e) => setFilters(project.id, { search: e.target.value })}
          onKeyDown={(e) => e.key === 'Escape' && (e.currentTarget.blur(), setFilters(project.id, { search: '' }))}
        />
        {f.search && (
          <button className="search-clear" onClick={() => setFilters(project.id, { search: '' })} aria-label="Clear search">
            <X size={13} />
          </button>
        )}
      </div>

      {/* Labels filter: chips for quick toggling, the dropdown for everything */}
      <Popover
        width={230}
        trigger={({ toggle: t, ref, open }) => (
          <button ref={ref} className={cx('filter-btn', (open || f.labelIds.length > 0) && 'on')} onClick={t}>
            <span className="filter-dots">
              {(f.labelIds.length ? project.labels.filter((l) => f.labelIds.includes(l.id)) : project.labels)
                .slice(0, 3)
                .map((l) => (
                  <span key={l.id} className="label-dot" style={{ background: l.color }} />
                ))}
            </span>
            Labels{f.labelIds.length ? ` · ${f.labelIds.length}` : ''}
            <ChevronDown size={13} />
          </button>
        )}
      >
        {(close) => (<SearchScope>{(q, setQ) => (<>
        {project.labels.length > 0 && <MenuSearch value={q} onChange={setQ} placeholder="Search labels…" />}
        {project.labels.length === 0 && <div className="menu-empty">No labels in this project yet.</div>}
        <div className="menu-scroll">
          {q.trim() && !project.labels.some((l) => matches(l.name, q)) && <div className="menu-empty">No labels match “{q.trim()}”.</div>}
          {project.labels.filter((l) => matches(l.name, q)).map((l) => (
            <MenuItem
              key={l.id}
              icon={<span className="label-dot" style={{ background: l.color }} />}
              right={f.labelIds.includes(l.id) ? <Check size={14} /> : null}
              onClick={() => setFilters(project.id, { labelIds: toggle(f.labelIds, l.id) })}
            >
              {l.name}
            </MenuItem>
          ))}
        </div>
        <MenuSeparator />
        <MenuItem icon={<Pencil size={14} />} onClick={() => { close(); openProjectSettings(project.id, 'labels'); }}>
          Edit labels
        </MenuItem>
        </>)}</SearchScope>)}
      </Popover>

      <Popover
        width={240}
        trigger={({ toggle: t, ref, open }) => (
          <button ref={ref} className={cx('filter-btn', (open || f.epicIds.length > 0) && 'on')} onClick={t}>
            <Layers size={13} />
            Epic{f.epicIds.length ? ` · ${f.epicIds.length}` : ''}
            <ChevronDown size={13} />
          </button>
        )}
      >
        <SearchScope>{(q, setQ) => (<>
        {epics.length > 0 && <MenuSearch value={q} onChange={setQ} placeholder="Search epics…" />}
        <div className="menu-scroll">
          {!q.trim() && <MenuItem
            icon={<EpicSwatch />}
            right={f.epicIds.includes(NO_EPIC) ? <Check size={14} /> : null}
            onClick={() => setFilters(project.id, { epicIds: toggle(f.epicIds, NO_EPIC) })}
          >
            No epic
          </MenuItem>}
          {epics.length > 0 && !q.trim() && <MenuSeparator />}
          {q.trim() && !epics.some((e) => matches(e.name, q)) && <div className="menu-empty">No epics match “{q.trim()}”.</div>}
          {epics.filter((e) => matches(e.name, q)).map((e) => (
            <MenuItem
              key={e.id}
              icon={<EpicSwatch color={e.color} />}
              right={f.epicIds.includes(e.id) ? <Check size={14} /> : null}
              onClick={() => setFilters(project.id, { epicIds: toggle(f.epicIds, e.id) })}
            >
              {e.name}
            </MenuItem>
          ))}
          {epics.length === 0 && <div className="menu-empty">No epics yet. Create them in Epics.</div>}
        </div>
        </>)}</SearchScope>
      </Popover>

      <Popover
        width={190}
        trigger={({ toggle: t, ref, open }) => (
          <button ref={ref} className={cx('filter-btn', (open || f.priorities.length > 0) && 'on')} onClick={t}>
            Priority{f.priorities.length ? ` · ${f.priorities.length}` : ''}
            <ChevronDown size={13} />
          </button>
        )}
      >
        {PRIORITIES.map((p) => (
          <MenuItem
            key={p.value}
            icon={<PriorityIcon priority={p.value} />}
            right={f.priorities.includes(p.value) ? <Check size={14} /> : null}
            onClick={() => setFilters(project.id, { priorities: toggle<Priority>(f.priorities, p.value) })}
          >
            {p.label}
          </MenuItem>
        ))}
      </Popover>

      <Popover
        width={190}
        trigger={({ toggle: t, ref, open }) => (
          <button ref={ref} className={cx('filter-btn', (open || f.types.length > 0) && 'on')} onClick={t}>
            Type{f.types.length ? ` · ${f.types.length}` : ''}
            <ChevronDown size={13} />
          </button>
        )}
      >
        {STORY_TYPES.map((t) => (
          <MenuItem
            key={t.value}
            icon={<TypeIcon type={t.value} />}
            right={f.types.includes(t.value) ? <Check size={14} /> : null}
            onClick={() => setFilters(project.id, { types: toggle<StoryType>(f.types, t.value) })}
          >
            {t.label}
          </MenuItem>
        ))}
      </Popover>

      {active && (
        <>
          <span className="filter-count">
            <Filter size={12} /> {shown} of {total}
          </span>
          <button className="link-btn" onClick={() => clearFilters(project.id)}>
            Clear
          </button>
        </>
      )}
    </div>
  );
}

/** Gives a popover body its own search state (resets each time it opens). */
function SearchScope({ children }: { children: (q: string, setQ: (v: string) => void) => React.ReactNode }) {
  const [q, setQ] = useState('');
  return <>{children(q, setQ)}</>;
}
