import { useSyncExternalStore } from 'react';

/** Theme and motion follow the system until the visitor chooses. The choice stays in this browser, and other tabs follow it. */

const DARK = '(prefers-color-scheme: dark)', LESS = '(prefers-reduced-motion: reduce)';
type Key = 'theme' | 'motion';

// On <html>, because index.html puts what is stored there before the first paint
const chosen = () => document.documentElement.dataset;
const put = (key: Key, value?: string | null) => { if (value) chosen()[key] = value; else delete chosen()[key]; };

function listen(ear: () => void) {
  const stop = new AbortController(), { signal } = stop;
  addEventListener('settings', ear, { signal });
  addEventListener('storage', ({ key, newValue }) => {
    if (key !== 'theme' && key !== 'motion') return;
    put(key, newValue);
    ear();
  }, { signal });
  for (const query of [DARK, LESS]) matchMedia(query).addEventListener('change', ear, { signal });
  return () => stop.abort();
}

function keep(key: Key, value?: string) {
  put(key, value);
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch { /* storage is blocked, so it holds for this visit */ }
  dispatchEvent(new Event('settings'));
}

export const useDark = () => useSyncExternalStore(listen, () => (chosen().theme ? chosen().theme === 'dark' : matchMedia(DARK).matches), () => true);
/** Nothing is stored when the system already asks for the same, so a system that changes at sunset still can */
export const setDark = (dark: boolean) => keep('theme', matchMedia(DARK).matches === dark ? undefined : dark ? 'dark' : 'light');

export const useCalm = () => useSyncExternalStore(listen, () => matchMedia(LESS).matches && chosen().motion !== 'full', () => false);
export const setCalm = (calm: boolean) => keep('motion', calm ? undefined : 'full');
