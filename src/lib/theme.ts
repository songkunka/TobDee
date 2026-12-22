export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tobdee:theme';
const THEME_CHANGE_EVENT = 'tobdee-theme-change';

/**
 * Synchronous pre-paint script injected in RootLayout <head>.
 * Prevents any flash of light theme when the user has saved dark mode.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;}}catch(e){}})();`;

export function parseThemeMode(raw: unknown): ThemeMode {
  return raw === 'dark' ? 'dark' : 'light';
}

export function getClientTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  const attr = document.documentElement.dataset.theme;
  if (attr === 'dark' || attr === 'light') return attr;
  try {
    return parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return 'light';
  }
}

export function applyClientTheme(mode: ThemeMode): ThemeMode {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = mode;
    document.documentElement.style.colorScheme = mode;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Storage may be unavailable in restricted browsing contexts.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }
  return mode;
}

export function toggleClientTheme(): ThemeMode {
  return applyClientTheme(getClientTheme() === 'dark' ? 'light' : 'dark');
}

export function subscribeTheme(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) {
      const next = parseThemeMode(event.newValue);
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      callback();
    }
  };
  window.addEventListener(THEME_CHANGE_EVENT, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, callback);
    window.removeEventListener('storage', onStorage);
  };
}
