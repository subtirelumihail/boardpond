/**
 * Links to websites (and mailto:) open in the system browser / mail app, never inside the app window.
 *
 * - Editable notes and descriptions: BlockNote opens a clicked link with window.open, which does
 *   nothing in the desktop app's webview, so window.open is routed to the system browser there.
 * - Everywhere else (read-only descriptions, plugin pages, settings): a plain <a href> would load the
 *   site in place of the app, so those clicks are caught here and opened outside.
 * `#pb:` references and other in-app links are left alone.
 */
import { isTauri } from './env';

const EXTERNAL = /^(https?:|mailto:)/i;

export async function openExternal(url: string) {
  if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_external', { url });
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function installLinkHandler() {
  if (isTauri) {
    const open = window.open.bind(window);
    window.open = (url?: string | URL, target?: string, features?: string) => {
      const href = url?.toString() ?? '';
      if (EXTERNAL.test(href)) {
        void openExternal(href).catch((err) => console.error('[boardpond] could not open link', err));
        return null;
      }
      return open(url, target, features);
    };
  }

  document.addEventListener(
    'click',
    (e) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const a = (e.target as Element | null)?.closest?.('a[href]');
      const href = a?.getAttribute('href') ?? '';
      if (!a || !EXTERNAL.test(href)) return;
      // Inside an editable editor BlockNote handles the click itself (through window.open, above).
      if (a.closest('.ProseMirror[contenteditable="true"]')) return;
      e.preventDefault();
      void openExternal(href).catch((err) => console.error('[boardpond] could not open link', err));
    },
    true,
  );
}
