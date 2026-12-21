'use client';

import { useEffect, useState } from 'react';
import { suggestedYear } from '@/modules/profiles/answers';
import { apiRequest } from '@/lib/api/client';

export function useProfileEditor<T extends object>(empty: T) {
  const url = '/api/v1/profile';
  const [yearSuggestion, setYearSuggestion] = useState<number | null>(null);
  const [ageLocked, setAgeLocked] = useState(false);
  const [original, setOriginal] = useState<T | null>(null);
  const [draft, setDraft] = useState<T>(empty);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result = await apiRequest<{ profile: T | null; verifiedSuggestion?: unknown; kyc?: { isVerified: boolean } }>(url);
      if (cancelled) return;
      if (result.ok) {
        // Never merge a browser-wide preview draft into a signed-in user's profile.
        const profile = result.data.profile;
        setYearSuggestion(result.meta?.isMock === false ? suggestedYear(result.data.verifiedSuggestion) : null);
        setAgeLocked(!!result.data.kyc?.isVerified);
        setOriginal(profile);
        setDraft(profile ?? empty);
      } else {
        setFailed(true);
      }
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [url, empty]);

  function change(fields: Partial<T>) {
    setError('');
    setDraft(prev => ({ ...prev, ...fields }));
  }

  async function save(patch: object, destination: string) {
    if (saving) return;
    setError('');
    if (Object.keys(patch).length) {
      setSaving(true);
      const result = await apiRequest(url, { method: 'PATCH', body: JSON.stringify(patch) });
      if (!result.ok) {
        setSaving(false);
        setError(result.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
          ? 'ไม่สามารถบันทึกโปรไฟล์ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'
          : result.error.code === 'ERR_AGE_BELOW_MINIMUM'
          ? 'อายุยังไม่ถึงเกณฑ์ กรุณาตรวจสอบปีเกิด'
          : result.error.code === 'ERR_UNAUTHENTICATED'
            ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
            : 'บันทึกไม่ได้ ข้อมูลที่แก้ยังอยู่ในหน้านี้ กรุณาลองอีกครั้ง');
        return;
      }
    }
    // Re-read server-rendered profile data after the existing PATCH endpoint succeeds.
    window.location.replace(destination);
  }

  return { yearSuggestion, ageLocked, original, draft, loading, failed, saving, error, setError, change, save };
}

// Only fields explicitly included by the form can be written. Keep unedited nulls and arrays intact.
export function changedFields<T extends object>(original: T, fields: Partial<T>): Partial<T> {
  const patch: Partial<T> = {};
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const before = original[key];
    const after = fields[key];
    if (typeof before === 'string' && (before.trim() || null) === after) continue;
    if (JSON.stringify(before) !== JSON.stringify(after)) patch[key] = after;
  }
  return patch;
}
