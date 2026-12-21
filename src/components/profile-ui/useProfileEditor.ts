'use client';

import { useEffect, useState } from 'react';
import { suggestedYear } from '@/modules/profiles/answers';
import { apiRequest } from '@/lib/api/client';
import type { MatchingProfileCooldown } from '@/modules/profiles/completion';

interface ProfileApiResponse<T> {
  profile: T | null;
  accountBirthDate?: string | null;
  cooldown?: MatchingProfileCooldown;
  verifiedSuggestion?: unknown;
  kyc?: { isVerified: boolean };
}

const unlockedCooldown: MatchingProfileCooldown = {
  locked: false,
  lastUpdatedAt: null,
  nextAllowedAt: null,
  remainingMs: 0,
  remainingLabel: null,
  nextAllowedLabel: null,
};

export function useProfileEditor<T extends object>(empty: T) {
  const url = '/api/v1/profile';
  const [yearSuggestion, setYearSuggestion] = useState<number | null>(null);
  const [ageLocked, setAgeLocked] = useState(false);
  const [cooldown, setCooldown] = useState<MatchingProfileCooldown>(unlockedCooldown);
  const [original, setOriginal] = useState<T | null>(null);
  const [draft, setDraft] = useState<T>(empty);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const result = await apiRequest<ProfileApiResponse<T>>(url);
      if (cancelled) return;
      if (result.ok) {
        // Never merge a browser-wide preview draft into a signed-in user's profile.
        const profile = result.data.profile;
        const accountBirthDate = result.data.accountBirthDate ?? null;
        setYearSuggestion(
          result.meta?.isMock === false
            ? suggestedYear(result.data.verifiedSuggestion)
            : null,
        );
        setAgeLocked(!!result.data.kyc?.isVerified);
        setCooldown(result.data.cooldown ?? unlockedCooldown);
        const hydrated = profile
          ? ({ ...empty, ...profile } as T)
          : ({
              ...empty,
              ...(accountBirthDate ? { birth_date: accountBirthDate } : {}),
            } as T);
        setOriginal(profile ? hydrated : null);
        setDraft(hydrated);
      } else {
        setFailed(true);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [url, empty]);

  function change(fields: Partial<T>) {
    setError('');
    setDraft((prev) => ({ ...prev, ...fields }));
  }

  async function save(patch: object, destination: string) {
    if (saving) return;
    setError('');
    if (Object.keys(patch).length) {
      setSaving(true);
      const result = await apiRequest(url, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (!result.ok) {
        setSaving(false);
        const details =
          result.error.details && typeof result.error.details === 'object'
            ? (result.error.details as Record<string, unknown>)
            : null;
        const remainText =
          typeof details?.remainingLabel === 'string'
            ? ` (แก้ไขได้อีกครั้งในอีก ${details.remainingLabel})`
            : '';
        setError(
          result.error.code === 'ERR_RATE_LIMITED'
            ? `คุณสามารถเปลี่ยนข้อมูลจับคู่แบบสอบถามได้วันละ 1 ครั้ง (ทุก 24 ชั่วโมง)${remainText}`
            : result.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
              ? 'ไม่สามารถบันทึกโปรไฟล์ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'
              : result.error.code === 'ERR_AGE_BELOW_MINIMUM'
                ? 'ขออภัย เว็บไซต์นี้เปิดรับเฉพาะผู้ที่มีอายุ 18 ปีขึ้นไปเท่านั้น กรุณาตรวจสอบวันเดือนปีเกิด'
                : result.error.code === 'ERR_UNAUTHENTICATED'
                  ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'
                  : 'ไม่สามารถบันทึกข้อมูลได้ ข้อมูลที่คุณเลือกยังคงอยู่ในหน้านี้ กรุณาลองใหม่อีกครั้ง',
        );
        return;
      }
    }
    // Re-read server-rendered profile data after the existing PATCH endpoint succeeds.
    window.location.replace(destination);
  }

  return {
    yearSuggestion,
    ageLocked,
    cooldown,
    original,
    draft,
    loading,
    failed,
    saving,
    error,
    setError,
    change,
    save,
  };
}

// Only fields explicitly included by the form can be written. Keep unedited nulls and arrays intact.
export function changedFields<T extends object>(
  original: T,
  fields: Partial<T>,
): Partial<T> {
  const patch: Partial<T> = {};
  for (const key of Object.keys(fields) as (keyof T)[]) {
    const before = original[key];
    const after = fields[key];
    if (typeof before === 'string' && (before.trim() || null) === after) continue;
    if (JSON.stringify(before) !== JSON.stringify(after)) patch[key] = after;
  }
  return patch;
}
