import { Columns3, PanelRightOpen, Trash2 } from 'lucide-react';
import type { Epic } from '@boardpond/core';
import { actions } from '../../store';
import { setFilters, setView, useUi } from '../../ui';
import { EMPTY_FILTERS } from '@boardpond/core';
import { confirmDialog } from '../ui/Confirm';
import type { MenuSpec } from '../ui/ContextMenu';
import { PROJECT_COLORS } from '@boardpond/core';

export function showEpicOnBoard(epic: Epic) {
  setFilters(epic.projectId, { ...EMPTY_FILTERS, epicIds: [epic.id] });
  setView('board');
}

export async function deleteEpicWithConfirm(epic: Epic) {
  const count = actions().data.stories.filter((s) => s.epicId === epic.id).length;
  const ok = await confirmDialog({
    title: `Delete epic “${epic.name}”?`,
    message: count ? `Its ${count} ${count === 1 ? 'story stays' : 'stories stay'} on the board, without an epic.` : 'This epic has no stories.',
    confirmLabel: 'Delete epic',
    danger: true,
  });
  if (!ok) return;
  actions().deleteEpic(epic.id);
  if (useUi.getState().openEpicId === epic.id) useUi.setState({ openEpicId: null });
}

export function epicContextMenu(epic: Epic): MenuSpec[] {
  return [
    { label: 'Open', icon: <PanelRightOpen size={14} />, onSelect: () => useUi.setState({ openEpicId: epic.id }) },
    { label: 'Show stories on board', icon: <Columns3 size={14} />, onSelect: () => showEpicOnBoard(epic) },
    {
      label: 'Color',
      icon: <span className="epic-swatch" style={{ background: epic.color }} />,
      submenu: PROJECT_COLORS.map((c) => ({
        label: <span className="color-row"><span className="epic-swatch" style={{ background: c }} /></span>,
        checked: c === epic.color,
        onSelect: () => actions().updateEpic(epic.id, { color: c }),
      })),
    },
    { type: 'separator' },
    { label: 'Delete epic', icon: <Trash2 size={14} />, danger: true, onSelect: () => void deleteEpicWithConfirm(epic) },
  ];
}
