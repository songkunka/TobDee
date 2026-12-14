"use client";

import React from "react";
import Link from "next/link";

interface OnboardingShellProps {
  currentStep: number;
  totalSteps: number;
  onBack?: () => void;
  onSaveExit?: () => void;
  saving?: boolean;
  exitHref?: string;
  rightAction?: React.ReactNode;
  children: React.ReactNode;
}

export function OnboardingShell({
  currentStep,
  totalSteps,
  onBack,
  onSaveExit,
  saving = false,
  exitHref = "/choose-role",
  rightAction,
  children,
}: OnboardingShellProps) {
  const safeTotal = Math.max(1, totalSteps);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((currentStep / safeTotal) * 100)),
  );

  return (
    <div className="min-h-screen bg-[var(--tb-surface)] text-[var(--tb-text-primary)]">
      {/* Thin top progress bar */}
      <div
        className="fixed inset-x-0 top-0 z-20 h-1 bg-[var(--tb-surface-subtle)]"
        role="progressbar"
        aria-valuenow={progressPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`ขั้นตอนที่ ${currentStep} จาก ${safeTotal}`}
      >
        <div
          className="h-full bg-[var(--tb-text-primary)] transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Top bar: Back (left), TobDee wordmark (center), Save & exit (right) */}
      <header className="sticky top-1 z-10 border-b border-[var(--tb-border)] bg-[var(--tb-surface)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex min-w-[100px] items-center">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="rounded-lg px-2 py-1.5 text-sm font-medium text-[var(--tb-text-secondary)] transition hover:bg-[var(--tb-surface-subtle)] hover:text-[var(--tb-text-primary)]"
              >
                ← ย้อนกลับ
              </button>
            ) : (
              <span className="text-xs text-[var(--tb-text-secondary)]">
                {currentStep} / {safeTotal}
              </span>
            )}
          </div>

          <span className="text-base font-bold tracking-tight text-[var(--tb-text-primary)]">
            ตอบดี <span className="font-medium text-[var(--tb-brand-accent)]">TobDee</span>
          </span>

          <div className="flex min-w-[100px] items-center justify-end gap-2">
            {rightAction ? (
              rightAction
            ) : onSaveExit ? (
              <button
                type="button"
                onClick={onSaveExit}
                disabled={saving}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--tb-text-secondary)] transition hover:bg-[var(--tb-surface-subtle)] hover:text-[var(--tb-text-primary)] disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกและออก"}
              </button>
            ) : (
              <Link
                href={exitHref}
                className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--tb-text-secondary)] transition hover:bg-[var(--tb-surface-subtle)] hover:text-[var(--tb-text-primary)]"
              >
                ออก
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-3.75rem)] max-w-2xl flex-col items-center justify-center px-4 py-12 sm:px-6">
        {children}
      </main>
    </div>
  );
}
