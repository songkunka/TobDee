'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState, useTransition, type ComponentProps, type ReactNode } from 'react';
import { DeeDee } from '@/components/brand/DeeDee';
import './state-blocks.css';

/**
 * UX/UI Foundation Guidelines for TobDee:
 * - Never hide critical decision info inside `InfoTip` (price, service fees, minimum withdrawal,
 *   18+ eligibility, form errors, or publish blockers must remain directly visible).
 * - Use `InfoTip` only for secondary explanations (quality-check criteria, formula definitions).
 * - Separate empty states clearly (`no-data` vs `no-results` vs `blocked`) with actionable next steps.
 * - Never fabricate loading percentages, and never auto-retry state-changing transactions blindly.
 */

type DeeDeePose = ComponentProps<typeof DeeDee>['pose'];
type DeeDeePlacement = ComponentProps<typeof DeeDee>['placement'];

export interface StateAction {
  label: string;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}

function AlertGlyph({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9.5" />
      <line x1="12" y1="8" x2="12" y2="12.5" />
      <circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function RefreshGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <polyline points="21 3 21 9 15 9" />
    </svg>
  );
}

function ClockGlyph({ size = 16, className }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function ActionControl({
  action,
  tone,
}: {
  action: StateAction;
  tone: 'primary' | 'secondary' | 'link';
}) {
  const className =
    tone === 'primary'
      ? 'td-state-btn-primary'
      : tone === 'secondary'
        ? 'td-state-btn-secondary'
        : 'td-state-btn-link';

  if (action.href && !action.disabled) {
    return (
      <Link href={action.href} className={className}>
        {action.label}
      </Link>
    );
  }
  return (
    <button
      type="button"
      className={className}
      disabled={action.disabled}
      onClick={action.onClick}
    >
      {action.label}
    </button>
  );
}

export interface FieldErrorProps {
  id: string;
  message?: string | null;
  hint?: string;
  className?: string;
}

/**
 * Inline field validation error bound via `aria-describedby={id}` on its input.
 * Combines border accent, alert icon, and actionable recovery copy (never color alone).
 */
export function FieldError({ id, message, hint, className }: FieldErrorProps) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className={className ? `td-field-error ${className}` : 'td-field-error'}
    >
      <AlertGlyph size={16} className="td-field-error-icon" />
      <span className="td-field-error-body">
        <span>{message}</span>
        {hint && <span className="td-field-error-hint">{hint}</span>}
      </span>
    </p>
  );
}

export interface EmptyStateProps {
  variant?: 'no-data' | 'no-results' | 'blocked';
  mascot?: DeeDeePose;
  mascotPlacement?: DeeDeePlacement;
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  hint?: string;
  primaryAction?: StateAction;
  secondaryAction?: StateAction;
  compact?: boolean;
  className?: string;
}

/**
 * Standardized empty state distinguishing `no-data`, `no-results`, and `blocked`,
 * always pairing clear explanation with a genuine next action.
 */
export function EmptyState({
  variant = 'no-data',
  mascot,
  mascotPlacement = 'empty',
  icon,
  title,
  description,
  hint,
  primaryAction,
  secondaryAction,
  compact = false,
  className,
}: EmptyStateProps) {
  return (
    <div
      role="status"
      data-variant={variant}
      data-compact={compact ? 'true' : undefined}
      className={className ? `td-state-empty ${className}` : 'td-state-empty'}
    >
      {(mascot || icon) && (
        <div className="td-state-empty-visual" aria-hidden="true">
          {mascot ? (
            <DeeDee pose={mascot} placement={mascotPlacement} />
          ) : (
            <span className="td-state-empty-icon">{icon}</span>
          )}
        </div>
      )}
      <h2 className="td-state-empty-title">{title}</h2>
      {description && <div className="td-state-empty-desc">{description}</div>}
      {hint && <p className="td-state-empty-hint">{hint}</p>}
      {(primaryAction || secondaryAction) && (
        <div className="td-state-actions">
          {primaryAction && <ActionControl action={primaryAction} tone="primary" />}
          {secondaryAction && (
            <ActionControl
              action={secondaryAction}
              tone={primaryAction ? 'link' : 'secondary'}
            />
          )}
        </div>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  retrying?: boolean;
  useRouterRefresh?: boolean;
  /** Display when a state-changing request failed so users verify status before retrying. */
  transactionWarning?: string;
  secondaryAction?: StateAction;
  compact?: boolean;
  className?: string;
}

/**
 * Standardized error + safe-retry block.
 * Supports either an explicit `onRetry` handler or Next.js `router.refresh()`.
 */
export function ErrorState({
  title = 'โหลดข้อมูลไม่สำเร็จ',
  description = 'กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง',
  retryLabel = 'ลองอีกครั้ง',
  onRetry,
  retrying = false,
  useRouterRefresh = false,
  transactionWarning,
  secondaryAction,
  compact = false,
  className,
}: ErrorStateProps) {
  const router = useRouter();
  const [refreshPending, startTransition] = useTransition();
  const busy = retrying || refreshPending;
  const canRetry = Boolean(onRetry || useRouterRefresh);

  function handleRetry() {
    if (onRetry) {
      onRetry();
      return;
    }
    if (useRouterRefresh) {
      startTransition(() => router.refresh());
    }
  }

  return (
    <div
      role="alert"
      data-compact={compact ? 'true' : undefined}
      className={className ? `td-state-error ${className}` : 'td-state-error'}
    >
      <div className="td-state-error-main">
        <span className="td-state-error-badge" aria-hidden="true">
          <AlertGlyph size={18} />
        </span>
        <div className="td-state-error-copy">
          <p className="td-state-error-title">{title}</p>
          {description && <p className="td-state-error-desc">{description}</p>}
          {transactionWarning && (
            <p className="td-state-error-warn">{transactionWarning}</p>
          )}
        </div>
      </div>

      {(canRetry || secondaryAction) && (
        <div className="td-state-error-actions">
          {canRetry && (
            <button
              type="button"
              className="td-state-btn-secondary"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={handleRetry}
            >
              <RefreshGlyph size={15} />
              <span>{busy ? 'กำลังโหลดใหม่...' : retryLabel}</span>
            </button>
          )}
          {secondaryAction && <ActionControl action={secondaryAction} tone="link" />}
        </div>
      )}
    </div>
  );
}

export interface SlowLoadNoticeProps {
  delayMs?: number;
  message?: string;
  retryLabel?: string;
  onRetry?: () => void;
  useRouterRefresh?: boolean;
  className?: string;
}

/**
 * Appears only if a read operation stays pending longer than `delayMs` (default 5s),
 * reassuring the user and offering a safe reload action without faking progress.
 */
export function SlowLoadNotice({
  delayMs = 5000,
  message = 'กำลังเชื่อมต่อนานกว่าปกติ กรุณารอสักครู่หรือลองโหลดใหม่',
  retryLabel = 'โหลดใหม่',
  onRetry,
  useRouterRefresh = false,
  className,
}: SlowLoadNoticeProps) {
  const [slow, setSlow] = useState(delayMs <= 0);
  const router = useRouter();
  const [refreshPending, startTransition] = useTransition();

  useEffect(() => {
    if (delayMs <= 0) {
      setSlow(true);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  if (!slow) return null;

  const canRetry = Boolean(onRetry || useRouterRefresh);

  function handleRetry() {
    if (onRetry) {
      onRetry();
      return;
    }
    if (useRouterRefresh) {
      startTransition(() => router.refresh());
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={className ? `td-slow-notice ${className}` : 'td-slow-notice'}
    >
      <div className="td-slow-notice-copy">
        <ClockGlyph size={16} className="td-slow-notice-icon" />
        <span>{message}</span>
      </div>
      {canRetry && (
        <button
          type="button"
          className="td-state-btn-secondary"
          disabled={refreshPending}
          aria-busy={refreshPending || undefined}
          onClick={handleRetry}
        >
          <RefreshGlyph size={14} />
          <span>{refreshPending ? 'กำลังโหลดใหม่...' : retryLabel}</span>
        </button>
      )}
    </div>
  );
}

export interface LoadingSkeletonProps {
  label?: string;
  variant?: 'list' | 'cards' | 'form' | 'detail';
  rows?: number;
  slowDelayMs?: number;
  slowMessage?: string;
  onRetry?: () => void;
  useRouterRefresh?: boolean;
  className?: string;
}

/**
 * Structural loading skeleton matching real TobDee layouts to reduce CLS,
 * paired with a delayed `SlowLoadNotice` instead of silent infinite shimmer.
 */
export function LoadingSkeleton({
  label = 'กำลังโหลดข้อมูล',
  variant = 'list',
  rows = 3,
  slowDelayMs = 5000,
  slowMessage,
  onRetry,
  useRouterRefresh = false,
  className,
}: LoadingSkeletonProps) {
  const count = Math.max(1, Math.min(8, rows));

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      data-variant={variant}
      className={className ? `td-state-loading ${className}` : 'td-state-loading'}
    >
      <span className="sr-only">{label}</span>

      {variant === 'cards' && (
        <div className="td-skel-grid">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="td-skel-card">
              <span className="td-shimmer td-skel-line" style={{ width: '42%', height: 14 }} />
              <span className="td-shimmer td-skel-line" style={{ width: '62%', height: 28 }} />
              <span className="td-shimmer td-skel-line" style={{ width: '80%', height: 12 }} />
            </div>
          ))}
        </div>
      )}

      {variant === 'list' && (
        <div className="td-skel-list">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="td-skel-row">
              <div className="td-skel-row-main">
                <span
                  className="td-shimmer td-skel-line"
                  style={{ width: i % 2 === 0 ? '58%' : '48%', height: 16 }}
                />
                <span
                  className="td-shimmer td-skel-line"
                  style={{ width: i % 2 === 0 ? '36%' : '42%', height: 12 }}
                />
              </div>
              <span
                className="td-shimmer td-skel-line"
                style={{ width: 76, height: 28, borderRadius: 999, flexShrink: 0 }}
              />
            </div>
          ))}
        </div>
      )}

      {variant === 'form' && (
        <div className="td-skel-card">
          <span className="td-shimmer td-skel-line" style={{ width: '34%', height: 22 }} />
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} style={{ display: 'grid', gap: 6 }}>
              <span className="td-shimmer td-skel-line" style={{ width: '24%', height: 13 }} />
              <span className="td-shimmer td-skel-line" style={{ width: '100%', height: 44 }} />
            </div>
          ))}
        </div>
      )}

      {variant === 'detail' && (
        <>
          <div className="td-skel-card">
            <span className="td-shimmer td-skel-line" style={{ width: '46%', height: 24 }} />
            <span className="td-shimmer td-skel-line" style={{ width: '78%', height: 14 }} />
          </div>
          <div className="td-skel-card">
            {Array.from({ length: count }).map((_, i) => (
              <span
                key={i}
                className="td-shimmer td-skel-line"
                style={{ width: i === count - 1 ? '64%' : '100%', height: 14 }}
              />
            ))}
          </div>
        </>
      )}

      {slowDelayMs > 0 && (
        <SlowLoadNotice
          delayMs={slowDelayMs}
          message={slowMessage}
          onRetry={onRetry}
          useRouterRefresh={useRouterRefresh}
        />
      )}
    </div>
  );
}
