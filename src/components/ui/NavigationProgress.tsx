'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { isTrackableNavigationLink } from './navigation-utils';

type BarPhase = 'idle' | 'loading' | 'finishing';

/**
 * Ultra-lightweight top route progress bar powered purely by GPU-composited
 * CSS transform/opacity transitions (no RAF/interval churn).
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [phase, setPhase] = useState<BarPhase>('idle');
  const lastRouteRef = useRef(routeKey);
  const finishTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  };

  // Complete bar cleanly whenever the route changes
  useEffect(() => {
    if (lastRouteRef.current === routeKey) return;
    lastRouteRef.current = routeKey;
    clearTimers();

    setPhase((prev) => {
      if (prev === 'idle') return 'idle';
      finishTimerRef.current = window.setTimeout(() => {
        setPhase('idle');
        finishTimerRef.current = null;
      }, 240);
      return 'finishing';
    });
  }, [routeKey]);

  // Single delegated click listener for all internal <Link>/<a> navigations
  useEffect(() => {
    const startLoading = () => {
      clearTimers();
      setPhase('loading');
      // Safety reset if navigation is cancelled (e.g. unsaved-changes confirm)
      safetyTimerRef.current = window.setTimeout(() => {
        setPhase('idle');
        safetyTimerRef.current = null;
      }, 8000);
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const trackable = isTrackableNavigationLink(
        {
          href: anchor.getAttribute('href'),
          target: anchor.getAttribute('target'),
          hasDownload: anchor.hasAttribute('download'),
          defaultPrevented: event.defaultPrevented,
          button: event.button,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
        },
        window.location.href,
      );

      if (trackable) {
        startLoading();
      }
    };

    const handlePopState = () => {
      startLoading();
    };

    document.addEventListener('click', handleClick, false);
    window.addEventListener('popstate', handlePopState);
    return () => {
      clearTimers();
      document.removeEventListener('click', handleClick, false);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  if (phase === 'idle') return null;

  return (
    <div
      className="td-nav-progress"
      data-phase={phase}
      role="progressbar"
      aria-label="กำลังเปลี่ยนหน้า"
      aria-busy="true"
    >
      <span className="td-nav-progress-bar" />
    </div>
  );
}
