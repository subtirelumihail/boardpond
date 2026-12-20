import { Download, Monitor, Moon, Settings, Sun, Upload } from 'lucide-react';
import { normalizeData, type ThemePreference } from '@boardpond/core';
import { actions, appStore, useApp } from '../store';
import { useUi } from '../ui';
import { cx } from '../lib/format';
import { modKey, isTauri } from '../platform/env';
import { pickTextFile, saveFile } from '../platform/files';
import { confirmDialog } from './ui/Confirm';
import { toast } from './ui/Toast';
import { CommandLineSettings } from './CommandLineSettings';

export function SettingsView() {
  const theme = useApp((s) => s.data.settings.theme);
  const counts = useApp((s) => `${s.data.projects.length} projects · ${s.data.stories.length} stories · ${s.data.epics.length} epics · ${s.data.notes.length} notes`);

  const exportBackup = async () => {
    const data = appStore.getState().data;
    const date = new Date().toISOString().slice(0, 10);
    const ok = await saveFile({
      defaultName: `boardpond-backup-${date}.json`,
      data: JSON.stringify(data, null, 2),
      filter: { name: 'JSON', extensions: ['json'] },
    });
    if (ok) toast('Backup exported');
  };

  const importBackup = async () => {
    const text = await pickTextFile('application/json,.json');
    if (!text) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      toast('That file is not valid JSON', 'error');
      return;
    }
    const data = normalizeData(parsed);
    const ok = await confirmDialog({
      title: 'Replace all data?',
      message: `Importing will replace everything with ${data.projects.length} projects, ${data.stories.length} stories and ${data.notes.length} notes from the backup.`,
      confirmLabel: 'Import',
      danger: true,
    });
    if (!ok) return;
    actions().replaceData(data);
    useUi.setState({ openStoryId: null, openNoteId: null });
    toast('Backup imported');
  };

  const themes: { value: ThemePreference; label: string; Icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', Icon: Sun },
    { value: 'dark', label: 'Dark', Icon: Moon },
    { value: 'system', label: 'System', Icon: Monitor },
  ];

  return (
    <div className="page-inner">
      <header className="page-header" data-tauri-drag-region>
        <div className="page-title" data-tauri-drag-region>
          <span className="project-swatch lg plugin-swatch">
            <Settings size={16} />
          </span>
          <h1>Settings</h1>
        </div>
      </header>
      <div className="plugins-scroll">
        <div className="settings-content">
      <div className="settings-section">
        <div className="settings-title">Appearance</div>
        <div className="theme-options">
          {themes.map(({ value, label, Icon }) => (
            <button key={value} className={cx('theme-option', theme === value && 'active')} onClick={() => actions().updateSettings({ theme: value })}>
              <Icon size={16} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-title">Data</div>
        <p className="form-hint">
          Everything is stored locally {isTauri ? 'in a file on this computer' : 'in this browser'}. No account, no server. {counts}.
        </p>
        <div className="settings-actions">
          <button className="btn" onClick={exportBackup}>
            <Download size={14} /> Export backup
          </button>
          <button className="btn" onClick={importBackup}>
            <Upload size={14} /> Import backup
          </button>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-title">Command line &amp; AI agents</div>
        <CommandLineSettings />
      </div>

      <div className="settings-section">
        <div className="settings-title">Keyboard shortcuts</div>
        <div className="shortcuts">
          <span>New story / note</span><kbd>N</kbd>
          <span>Search stories</span><kbd>/</kbd>
          <span>Settings</span><span><kbd>{modKey}</kbd> <kbd>,</kbd></span>
          <span>Board / Epics / Notes</span><span><kbd>{modKey}</kbd> <kbd>1</kbd> · <kbd>2</kbd> · <kbd>3</kbd></span>
          <span>Multi-select stories</span><span><kbd>{modKey}</kbd> click · <kbd>Shift</kbd> click</span>
          <span>Select all / delete selected</span><span><kbd>{modKey}</kbd> <kbd>A</kbd> · <kbd>⌫</kbd></span>
          <span>Item actions</span><span>Right click</span>
          <span>Toggle sidebar</span><span><kbd>{modKey}</kbd> <kbd>\</kbd></span>
          <span>Close panel</span><kbd>Esc</kbd>
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}
