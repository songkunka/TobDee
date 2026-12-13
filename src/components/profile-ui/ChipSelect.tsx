"use client";

import React, { useMemo, useState } from "react";

export interface ChipOption {
  value: string;
  label: string;
}

interface ChipSelectProps {
  options: readonly ChipOption[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
  multiple?: boolean;
  maxSelect?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
}

export function ChipSelect({
  options,
  selected,
  onChange,
  multiple = false,
  maxSelect,
  searchable = false,
  searchPlaceholder = "ค้นหาตัวเลือก...",
}: ChipSelectProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(trimmed) ||
        opt.value.toLowerCase().includes(trimmed),
    );
  }, [options, query]);

  const handleToggle = (value: string) => {
    const isSelected = selected.includes(value);
    if (!multiple) {
      onChange(isSelected ? [] : [value]);
      return;
    }
    if (isSelected) {
      onChange(selected.filter((item) => item !== value));
      return;
    }
    if (maxSelect && selected.length >= maxSelect) {
      return;
    }
    onChange([...selected, value]);
  };

  return (
    <div className="w-full space-y-4">
      {searchable && (
        <div className="mx-auto max-w-md">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2.5 text-sm text-[var(--tb-text-primary)] outline-none transition focus:border-[var(--tb-text-primary)] focus:ring-2 focus:ring-[var(--tb-text-primary)]/10"
          />
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2.5">
        {filtered.map((opt) => {
          const isSelected = selected.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => handleToggle(opt.value)}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-[var(--tb-text-primary)]/20 ${
                isSelected
                  ? "border-[var(--tb-control-selected)] bg-[var(--tb-control-selected)] text-[var(--tb-control-selected-text)]"
                  : "border-[var(--tb-border)] bg-[var(--tb-surface-subtle)] text-[var(--tb-text-primary)] hover:border-[var(--tb-text-secondary)]"
              }`}
            >
              {isSelected ? `✓ ${opt.label}` : opt.label}
            </button>
          );
        })}

        {filtered.length === 0 && (
          <p className="py-4 text-sm text-[var(--tb-text-secondary)]">
            ไม่พบตัวเลือกที่ตรงกับ &ldquo;{query}&rdquo;
          </p>
        )}
      </div>

      {multiple && maxSelect && (
        <p className="text-center text-xs text-[var(--tb-text-secondary)]">
          เลือกแล้ว {selected.length} / {maxSelect} รายการ
        </p>
      )}
    </div>
  );
}
