'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

export interface AutoGrowTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Disallow manual Enter line breaks while still letting long text wrap across lines. */
  singleLine?: boolean;
}

/**
 * Textarea that automatically grows to fit its entire content with zero inner
 * scrollbars—recalculating on value changes, accordion opens, and viewport resizes.
 */
export function AutoGrowTextarea({
  singleLine = false,
  className,
  rows = 1,
  value,
  onKeyDown,
  style,
  ...rest
}: AutoGrowTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Skip when hidden (e.g. inside a closed <details>) so ResizeObserver handles reveal
    if (el.offsetParent === null && el.clientWidth === 0) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useLayoutEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.round(entry.contentRect.width);
      if (nextWidth > 0 && nextWidth !== lastWidth) {
        lastWidth = nextWidth;
        syncHeight();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncHeight]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (singleLine && e.key === 'Enter') {
      e.preventDefault();
    }
    onKeyDown?.(e);
  };

  return (
    <textarea
      {...rest}
      ref={ref}
      rows={rows}
      value={value}
      onKeyDown={handleKeyDown}
      className={className}
      style={{
        resize: 'none',
        overflow: 'hidden',
        ...style,
      }}
    />
  );
}
