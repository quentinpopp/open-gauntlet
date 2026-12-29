import { useSyncExternalStore } from 'react';
import { THEME_KEY } from './theme-script';

/** Dark is the default; the light theme is the "light" class on <html>. */
export type Theme = 'dark' | 'light';

const current = (): Theme => (document.documentElement.classList.contains('light') ? 'light' : 'dark');

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['class'] });
  return () => observer.disconnect();
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => 'dark' as const);
}

export function toggleTheme(): void {
  const light = current() === 'dark';
  document.documentElement.classList.toggle('light', light);
  try {
    localStorage.setItem(THEME_KEY, light ? 'light' : 'dark');
  } catch {
    // Storage can be blocked; the theme then lasts until the next reload
  }
}
