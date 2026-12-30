'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api/client';

interface InlineNameEditorProps {
  initialName: string;
}

export function InlineNameEditor({ initialName }: InlineNameEditorProps) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initialName);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(initialName);
    if (!editing) setDraft(initialName);
  }, [initialName, editing]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(false), 3200);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  function startEdit() {
    setDraft(name);
    setError('');
    setSavedNotice(false);
    setEditing(true);
  }

  function cancelEdit() {
    setDraft(name);
    setError('');
    setEditing(false);
  }

  async function submitEdit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;

    const trimmed = draft.trim();
    if (trimmed.length < 2) {
      setError('กรุณากรอกชื่อแสดงผลอย่างน้อย 2 ตัวอักษร');
      return;
    }
    if (trimmed.length > 60) {
      setError('ชื่อแสดงผลต้องไม่เกิน 60 ตัวอักษร');
      return;
    }
    if (trimmed === name) {
      setEditing(false);
      return;
    }

    setSaving(true);
    setError('');
    const result = await apiRequest<{ user: { displayName: string | null } }>(
      '/api/v1/me',
      {
        method: 'PATCH',
        body: JSON.stringify({ displayName: trimmed }),
      },
    );
    setSaving(false);

    if (!result.ok) {
      setError(
        result.error.code === 'ERR_UNAUTHENTICATED'
          ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
          : 'ไม่สามารถบันทึกชื่อแสดงผลได้ กรุณาลองใหม่อีกครั้ง',
      );
      return;
    }

    const updated = result.data.user.displayName?.trim() || trimmed;
    setName(updated);
    setDraft(updated);
    setEditing(false);
    setSavedNotice(true);
    router.refresh();
  }

  if (editing) {
    return (
      <form
        className="pf-name-edit"
        onSubmit={submitEdit}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !saving) cancelEdit();
        }}
      >
        <div className="pf-name-edit-row">
          <label className="sr-only" htmlFor="pf-display-name-input">
            ชื่อแสดงผลหรือนามแฝง
          </label>
          <input
            id="pf-display-name-input"
            ref={inputRef}
            type="text"
            value={draft}
            disabled={saving}
            minLength={2}
            maxLength={60}
            placeholder="ชื่อแสดงผลหรือนามแฝง"
            onChange={(e) => {
              setError('');
              setDraft(e.target.value);
            }}
            className="pf-name-input"
          />
          <button type="submit" disabled={saving} className="pf-name-save">
            {saving ? 'กำลังบันทึก…' : 'บันทึก'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={cancelEdit}
            className="pf-name-cancel"
          >
            ยกเลิก
          </button>
        </div>
        <p className="pf-name-hint">
          ใช้เป็นชื่อเรียกหรือนามแฝงภายในระบบ ไม่จำเป็นต้องใช้ชื่อจริง
        </p>
        {error && (
          <p role="alert" className="pf-name-error">
            {error}
          </p>
        )}
      </form>
    );
  }

  return (
    <div className="pf-name-display">
      <div className="pf-name-row">
        <h1>{name}</h1>
        <button
          type="button"
          onClick={startEdit}
          className="pf-pencil-btn"
          aria-label="แก้ไขชื่อแสดงผล"
          title="แก้ไขชื่อแสดงผล"
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </button>
      </div>
      {savedNotice && (
        <span role="status" className="pf-name-saved">
          บันทึกแล้ว
        </span>
      )}
    </div>
  );
}
