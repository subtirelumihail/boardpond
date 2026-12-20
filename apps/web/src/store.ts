import { createAppStore, type AppState } from '@boardpond/core';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { createPlatformStorage } from './platform/storage';

export const appStore = createAppStore(createPlatformStorage());

// Dev-only handle for debugging / automated UI checks.
if (import.meta.env.DEV) (window as unknown as { __pb: typeof appStore }).__pb = appStore;

export function useApp<T>(selector: (s: AppState) => T): T {
  return useStore(appStore, selector);
}

export function useAppShallow<T>(selector: (s: AppState) => T): T {
  return useStore(appStore, useShallow(selector));
}

export const actions = () => appStore.getState();

export function useActiveProject() {
  return useApp((s) => s.data.projects.find((p) => p.id === s.data.settings.activeProjectId) ?? null);
}

// Make sure pending writes hit disk when the window closes.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => void appStore.getState().flush());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void appStore.getState().flush();
  });
}
