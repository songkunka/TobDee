"use client";

import React from "react";

export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--tb-surface-subtle)] text-[var(--tb-text-secondary)] border-[var(--tb-border)]",
  accent:
    "bg-[var(--td-emerald)]/10 text-[var(--tb-brand-accent)] border-[var(--td-emerald)]/25",
  success: "bg-[#16834a]/10 text-[var(--tb-success)] border-[#16834a]/25",
  warning: "bg-[#a96a13]/10 text-[var(--tb-warning)] border-[#a96a13]/25",
  danger: "bg-[#c43d3d]/10 text-[var(--tb-danger)] border-[#c43d3d]/25",
};

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
