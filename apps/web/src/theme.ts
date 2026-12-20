import { useEffect, useSyncExternalStore } from 'react';
import { useApp } from './store';

const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
const subscribe = (cb: () => void) => {
  mq?.addEventListener('change', cb);
  return () => mq?.removeEventListener('change', cb);
};

export function useResolvedTheme(): 'light' | 'dark' {
  const pref = useApp((s) => s.data.settings.theme);
  const systemDark = useSyncExternalStore(subscribe, () => !!mq?.matches);
  return pref === 'system' ? (systemDark ? 'dark' : 'light') : pref;
}

export function useApplyTheme() {
  const theme = useResolvedTheme();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
}
