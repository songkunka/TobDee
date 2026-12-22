'use client';

import { useSyncExternalStore } from 'react';
import {
  getClientTheme,
  subscribeTheme,
  toggleClientTheme,
  type ThemeMode,
} from '@/lib/theme';

const getServerSnapshot = (): ThemeMode => 'light';

export function ThemeToggleItem({ showDivider = true }: { showDivider?: boolean }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    getClientTheme,
    getServerSnapshot,
  );
  const isDark = theme === 'dark';

  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={isDark ? 'โหมดมืด เปิดอยู่ กดเพื่อสลับเป็นโหมดสว่าง' : 'โหมดสว่าง เปิดอยู่ กดเพื่อสลับเป็นโหมดมืด'}
        className="td-theme-row"
        onClick={() => toggleClientTheme()}
      >
        <span className="td-theme-row-label">
          {isDark ? (
            <svg
              aria-hidden="true"
              width={19}
              height={19}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              width={19}
              height={19}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
            </svg>
          )}
          <span>{isDark ? 'โหมดมืด' : 'โหมดสว่าง'}</span>
        </span>

        <span
          className="td-theme-track"
          data-dark={isDark ? 'true' : 'false'}
          aria-hidden="true"
        >
          <svg
            className="td-theme-track-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
          </svg>
          <svg
            className="td-theme-track-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
          </svg>
          <span className="td-theme-thumb" />
        </span>
      </button>
      {showDivider && <div className="td-theme-divider" aria-hidden="true" />}
    </>
  );
}
