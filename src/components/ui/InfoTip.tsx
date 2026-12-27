'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  computeTooltipPosition,
  type TooltipAlign,
  type TooltipPosition,
} from './tooltip-position';
import './info-tip.css';

/**
 * Inline `i` guide popover for secondary explanations (e.g., quality-check criteria,
 * metric formulas, optional tips). Never hide critical decision data such as prices,
 * service fees, minimum withdrawal amounts, 18+ eligibility, or validation errors inside InfoTip.
 */
export function InfoTip({
  label,
  title,
  text,
  align = 'center',
}: {
  label: string;
  title?: string;
  text: string;
  align?: TooltipAlign;
}) {
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pos, setPos] = useState<TooltipPosition | null>(null);

  const tipId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const visible = pinned || hovered || focused;

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleHoverClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHovered(false);
      closeTimerRef.current = null;
    }, 130);
  }, [clearCloseTimer]);

  const updatePosition = useCallback(() => {
    const btn = btnRef.current;
    const pop = popRef.current;
    if (!btn || !pop) return;

    const triggerRect = btn.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const width = popRect.width || pop.offsetWidth || 275;
    const height = popRect.height || pop.offsetHeight || 96;

    const next = computeTooltipPosition({
      trigger: {
        top: triggerRect.top,
        bottom: triggerRect.bottom,
        left: triggerRect.left,
        right: triggerRect.right,
        width: triggerRect.width,
        height: triggerRect.height,
      },
      popover: { width, height },
      viewport: {
        width: document.documentElement.clientWidth || window.innerWidth,
        height: window.innerHeight,
      },
      align,
    });
    setPos(next);
  }, [align]);

  useLayoutEffect(() => {
    if (!visible) return;
    updatePosition();
  }, [visible, updatePosition, title, text]);

  useEffect(() => {
    if (!visible) return;

    function handleOutside(event: Event) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (btnRef.current?.contains(target) || popRef.current?.contains(target)) {
        return;
      }
      setPinned(false);
      setHovered(false);
      setFocused(false);
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setPinned(false);
        setHovered(false);
        setFocused(false);
        btnRef.current?.focus();
      }
    }

    const handleReposition = () => updatePosition();

    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [visible, updatePosition]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  const portalNode =
    visible && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popRef}
            id={tipId}
            role="tooltip"
            className="td-infotip-portal"
            data-placement={pos?.placement ?? 'top'}
            data-ready={pos ? 'true' : 'false'}
            style={
              pos
                ? ({
                    top: `${pos.top}px`,
                    left: `${pos.left}px`,
                    maxHeight: `${pos.maxHeight}px`,
                    '--td-tip-arrow-x': `${pos.arrowX}px`,
                  } as React.CSSProperties)
                : { top: '-9999px', left: '-9999px' }
            }
            onPointerEnter={(e) => {
              if (e.pointerType !== 'touch') {
                clearCloseTimer();
                setHovered(true);
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') {
                scheduleHoverClose();
              }
            }}
          >
            <div
              className="td-infotip-scroll"
              style={pos ? { maxHeight: `${pos.maxHeight}px` } : undefined}
            >
              {title && <strong className="td-infotip-title">{title}</strong>}
              <span className="td-infotip-body">{text}</span>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <span className="td-infotip" data-open={visible ? 'true' : 'false'}>
      <button
        ref={btnRef}
        type="button"
        className="td-infotip-btn"
        aria-label={`คำอธิบาย: ${label}`}
        aria-describedby={visible ? tipId : undefined}
        aria-expanded={visible}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') {
            clearCloseTimer();
            setHovered(true);
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch') {
            scheduleHoverClose();
          }
        }}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          const next = e.relatedTarget;
          if (next instanceof Node && popRef.current?.contains(next)) return;
          setFocused(false);
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearCloseTimer();
          setPinned((prev) => {
            const next = !prev;
            if (!next) {
              setHovered(false);
              setFocused(false);
            }
            return next;
          });
        }}
      >
        i
      </button>
      {portalNode}
    </span>
  );
}
