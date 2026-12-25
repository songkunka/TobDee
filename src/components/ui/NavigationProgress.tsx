'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  extractAnchorNavigationLabel,
  isTrackableNavigationLink,
} from './navigation-utils';
import { NavLoadingDots } from './NavLoadingDots';

type BarPhase = 'idle' | 'loading' | 'finishing';

const PILL_DELAY_MS = 160;
const FINISH_DURATION_MS = 240;
const SAFETY_RESET_MS = 9000;

/**
 * Coordinated global navigation motion layer:
 * 1. Immediate luminous shimmering top progress bar (frame 0).
 * 2. Delayed frosted-glass status pill with 3-dot wave motion after 160ms so
 *    instant transitions stay quiet while slower server navigations feel alive.
 * 3. Root `data-nav-loading` + clicked-anchor `data-td-nav-active` flags so
 *    workspace content and clicked buttons respond cohesively with zero JS loops.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;

  const [phase, setPhase] = useState<BarPhase>('idle');
  const [showPill, setShowPill] = useState(false);
  const [targetLabel, setTargetLabel] = useState<string | null>(null);

  const lastRouteRef = useRef(routeKey);
  const activeAnchorRef = useRef<HTMLAnchorElement | null>(null);
  const pillTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (pillTimerRef.current !== null) {
      window.clearTimeout(pillTimerRef.current);
      pillTimerRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  };

  const clearDomMarkers = () => {
    delete document.documentElement.dataset.navLoading;
    if (activeAnchorRef.current) {
      delete activeAnchorRef.current.dataset.tdNavActive;
      activeAnchorRef.current = null;
    }
  };

  // Complete motion cleanly whenever the route changes
  useEffect(() => {
    if (lastRouteRef.current === routeKey) return;
    lastRouteRef.current = routeKey;
    clearTimers();
    clearDomMarkers();

    setPhase((prev) => {
      if (prev === 'idle') return 'idle';
      finishTimerRef.current = window.setTimeout(() => {
        setPhase('idle');
        setShowPill(false);
        setTargetLabel(null);
        finishTimerRef.current = null;
      }, FINISH_DURATION_MS);
      return 'finishing';
    });
  }, [routeKey]);

  // Single delegated click listener for all internal <Link>/<a> navigations
  useEffect(() => {
    const startLoading = (label: string | null, anchor: HTMLAnchorElement | null) => {
      clearTimers();
      clearDomMarkers();

      document.documentElement.dataset.navLoading = 'true';
      if (anchor) {
        anchor.dataset.tdNavActive = 'true';
        activeAnchorRef.current = anchor;
      }

      setTargetLabel(label);
      setShowPill(false);
      setPhase('loading');

      pillTimerRef.current = window.setTimeout(() => {
        setShowPill(true);
        pillTimerRef.current = null;
      }, PILL_DELAY_MS);

      // Safety reset if navigation is cancelled or stalls
      safetyTimerRef.current = window.setTimeout(() => {
        clearDomMarkers();
        setPhase('idle');
        setShowPill(false);
        setTargetLabel(null);
        safetyTimerRef.current = null;
      }, SAFETY_RESET_MS);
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
        startLoading(extractAnchorNavigationLabel(anchor), anchor);
      }
    };

    const handlePopState = () => {
      startLoading(null, null);
    };

    document.addEventListener('click', handleClick, false);
    window.addEventListener('popstate', handlePopState);
    return () => {
      clearTimers();
      clearDomMarkers();
      document.removeEventListener('click', handleClick, false);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  if (phase === 'idle') return null;

  return (
    <>
      <div
        className="td-nav-progress"
        data-phase={phase}
        role="progressbar"
        aria-label="กำลังเปลี่ยนหน้า"
        aria-busy="true"
      >
        <span className="td-nav-progress-bar">
          <span className="td-nav-progress-sheen" aria-hidden="true" />
        </span>
      </div>

      {showPill && (
        <div
          className="td-nav-pill"
          data-phase={phase}
          role="status"
          aria-live="polite"
        >
          <span className="td-nav-pill-pulse" aria-hidden="true" />
          <span className="td-nav-pill-text">
            {targetLabel ? `กำลังเปิด ${targetLabel}` : 'กำลังโหลดหน้าถัดไป'}
          </span>
          <NavLoadingDots variant="pill" />
        </div>
      )}
    </>
  );
}
