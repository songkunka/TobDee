export type TooltipAlign = 'start' | 'center' | 'end';
export type TooltipPlacement = 'top' | 'bottom';

export interface TooltipGeometryInput {
  trigger: {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
  popover: {
    width: number;
    height: number;
  };
  viewport: {
    width: number;
    height: number;
  };
  align?: TooltipAlign;
  margin?: number;
  gap?: number;
}

export interface TooltipPosition {
  top: number;
  left: number;
  placement: TooltipPlacement;
  arrowX: number;
  maxHeight: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Computes viewport-safe fixed coordinates for a popover/tooltip so it never
 * clips off the top, bottom, left, or right edge on any screen size.
 */
export function computeTooltipPosition({
  trigger,
  popover,
  viewport,
  align = 'center',
  margin = 12,
  gap = 10,
}: TooltipGeometryInput): TooltipPosition {
  const maxHeight = Math.max(120, viewport.height - margin * 2);
  const popHeight = Math.min(popover.height, maxHeight);
  const popWidth = Math.min(popover.width, Math.max(120, viewport.width - margin * 2));

  const spaceAbove = trigger.top - margin;
  const spaceBelow = viewport.height - trigger.bottom - margin;

  let placement: TooltipPlacement;
  if (spaceAbove >= popHeight + gap) {
    placement = 'top';
  } else if (spaceBelow >= popHeight + gap) {
    placement = 'bottom';
  } else {
    placement = spaceBelow >= spaceAbove ? 'bottom' : 'top';
  }

  const rawTop =
    placement === 'top'
      ? trigger.top - gap - popHeight
      : trigger.bottom + gap;
  const top = Math.round(clamp(rawTop, margin, viewport.height - margin - popHeight));

  const triggerCenterX = trigger.left + trigger.width / 2;
  let rawLeft: number;
  if (align === 'start') {
    rawLeft = trigger.left - 4;
  } else if (align === 'end') {
    rawLeft = trigger.right - popWidth + 4;
  } else {
    rawLeft = triggerCenterX - popWidth / 2;
  }

  const left = Math.round(clamp(rawLeft, margin, viewport.width - margin - popWidth));
  const arrowX = Math.round(clamp(triggerCenterX - left, 14, Math.max(14, popWidth - 14)));

  return { top, left, placement, arrowX, maxHeight };
}
