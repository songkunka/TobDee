'use client';

import { useEffect, useRef, useState } from 'react';
import {
  formatTypedDateInput,
  isoToDisplayDate,
  parseDisplayDateToIso,
} from './birth-date-format';

interface BirthDateInputProps {
  id: string;
  value: string; // canonical ISO YYYY-MM-DD or '' (or raw invalid marker)
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  onChange: (isoOrInvalid: string) => void;
}

export function BirthDateInput({
  id,
  value,
  min = '1900-01-01',
  max,
  required,
  disabled,
  onChange,
}: BirthDateInputProps) {
  const [text, setText] = useState<string>(() => isoToDisplayDate(value));
  const pickerRef = useRef<HTMLInputElement>(null);

  // Sync external ISO value changes (e.g. initial async profile load or reset)
  useEffect(() => {
    const formatted = isoToDisplayDate(value);
    if (formatted) {
      setText(formatted);
    } else if (!value) {
      // Only clear text if parent cleared an already-complete date
      setText((prev) => (parseDisplayDateToIso(prev).complete ? '' : prev));
    }
  }, [value]);

  const handleTextChange = (raw: string) => {
    const formatted = formatTypedDateInput(raw);
    setText(formatted);

    if (!formatted) {
      onChange('');
      return;
    }

    const parsed = parseDisplayDateToIso(formatted);
    if (parsed.iso) {
      onChange(parsed.iso);
    } else if (parsed.complete) {
      // Signal invalid completed date so caller shows validation feedback
      onChange('invalid');
    } else {
      onChange('');
    }
  };

  const openCalendar = () => {
    const picker = pickerRef.current;
    if (!picker || disabled) return;
    if (typeof picker.showPicker === 'function') {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fallback for browsers that disallow showPicker without direct gesture
      }
    }
    picker.focus();
    picker.click();
  };

  const validIsoValue = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';

  return (
    <div className="ob-date-field">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="bday"
        className="ob-date-input ob-date-text"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        value={text}
        required={required}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(e) => handleTextChange(e.target.value)}
      />
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="ob-date-native-proxy"
        min={min}
        max={max}
        value={validIsoValue}
        disabled={disabled}
        onChange={(e) => {
          const iso = e.target.value;
          setText(isoToDisplayDate(iso));
          onChange(iso);
        }}
      />
      <button
        type="button"
        className="ob-date-cal-btn"
        aria-label="เปิดปฏิทินเลือกวันเกิด"
        disabled={disabled}
        onClick={openCalendar}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>
      <span id={`${id}-hint`} className="sr-only">
        กรอกวัน เดือน ปี ค.ศ. ในรูปแบบ วว/ดด/ปปปป เช่น 25/03/2000 หรือกดปุ่มปฏิทิน
      </span>
    </div>
  );
}
