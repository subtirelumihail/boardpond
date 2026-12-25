import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import '@blocknote/core/fonts/inter.css';
import '@blocknote/mantine/style.css';
import './styles.css';
import { App } from './App';
import { appStore } from './store';
import { mergeData, normalizeData, STORAGE_KEY } from '@boardpond/core';
import { onDataMergedOnSave, watchExternalChanges } from './platform/storage';
import { toast } from './components/ui/Toast';
import { seed } from './seed';
import { isTauri, isMac } from './platform/env';
import { initPlugins } from './plugins/host';
import { cleanUpAttachments } from './platform/attachments';
import { installLinkHandler } from './platform/links';
import { guardFileDrops } from './lib/editorFiles';

if (isTauri) document.documentElement.classList.add('tauri');
if (isMac) document.documentElement.classList.add('mac');
installLinkHandler();
guardFileDrops();

void appStore
  .getState()
  .hydrate(seed)
  .then(() => {
    // Plugins start once the board data is there for them to read.
    void initPlugins();
    // Delete attachment files that no story uses any more (removed / deleted last session).
    const used = new Set(appStore.getState().data.stories.flatMap((s) => (s.attachments ?? []).map((a) => a.id)));
    // Never on an empty board (e.g. data that failed to load): that would delete every file.
    if (appStore.getState().data.projects.length) setTimeout(() => void cleanUpAttachments(used), 5000);
    // Pick up edits made by the CLI / AI agents while the app is open.
    // Edits made in the app in the last moments (not saved yet) are merged with theirs, not dropped.
    watchExternalChanges(STORAGE_KEY, (text, base) => {
      try {
        const remote = normalizeData(JSON.parse(text));
        const local = appStore.getState().data;
        appStore.getState().replaceData(base ? mergeData(normalizeData(JSON.parse(base)), local, remote) : remote);
        toast('Board updated from outside the app');
      } catch (err) {
        console.error('[boardpond] could not reload external changes', err);
      }
    });
    onDataMergedOnSave((merged) => appStore.getState().replaceData(merged));
  });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
