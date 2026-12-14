"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChipSelect } from "@/components/profile-ui/ChipSelect";
import { OnboardingShell } from "@/components/profile-ui/OnboardingShell";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest, DRAFT_STORAGE_KEYS } from "@/lib/api/client";
import {
  calculateRespondentCompletion,
  evaluateSelfDeclaredAgeEligibility,
} from "@/modules/profiles/completion";
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
} from "@/modules/profiles/options";

const STEPS = [
  "age",
  "gender",
  "location",
  "education",
  "occupation",
  "income",
  "interests",
  "review",
  "complete",
] as const;

type StepKey = (typeof STEPS)[number];

interface DraftProfile {
  display_alias: string;
  birth_year: string;
  age_confirmed_18_plus: boolean;
  gender: string | null;
  region: string | null;
  province: string | null;
  education_level: string | null;
  occupations: string[];
  income_range: string | null;
  interests: string[];
}

const INITIAL_DRAFT: DraftProfile = {
  display_alias: "",
  birth_year: "",
  age_confirmed_18_plus: false,
  gender: null,
  region: null,
  province: null,
  education_level: null,
  occupations: [],
  income_range: null,
  interests: [],
};

function labelOf(
  options: readonly { value: string; label: string }[],
  value: string | null,
) {
  if (!value) return "ข้าม / ยังไม่ระบุ";
  return options.find((o) => o.value === value)?.label ?? value;
}

export default function RespondentOnboardingPage() {
  const router = useRouter();
  const [stepIndex, setStepIndex] = useState(0);
  const [draft, setDraft] = useState<DraftProfile>(INITIAL_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const step: StepKey = STEPS[stepIndex] ?? "age";

  useEffect(() => {
    let cancelled = false;
    async function loadExisting() {
      try {
        const saved = window.localStorage.getItem(DRAFT_STORAGE_KEYS.respondent);
        if (saved && !cancelled) {
          const parsed = JSON.parse(saved) as Partial<DraftProfile>;
          setDraft((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // Ignore storage errors
      }

      const res = await apiRequest<{ profile: Record<string, unknown> | null }>(
        "/api/v1/respondent/profile",
      );
      if (cancelled || !res.ok || !res.data.profile) return;
      const p = res.data.profile;
      setDraft((prev) => ({
        ...prev,
        display_alias:
          typeof p.display_alias === "string" ? p.display_alias : prev.display_alias,
        birth_year:
          typeof p.birth_year === "number" ? String(p.birth_year) : prev.birth_year,
        age_confirmed_18_plus:
          typeof p.age_confirmed_18_plus === "boolean"
            ? p.age_confirmed_18_plus
            : prev.age_confirmed_18_plus,
        gender: typeof p.gender === "string" ? p.gender : prev.gender,
        region: typeof p.region === "string" ? p.region : prev.region,
        province: typeof p.province === "string" ? p.province : prev.province,
        education_level:
          typeof p.education_level === "string"
            ? p.education_level
            : prev.education_level,
        occupations: Array.isArray(p.occupations)
          ? (p.occupations as string[])
          : prev.occupations,
        income_range:
          typeof p.income_range === "string" ? p.income_range : prev.income_range,
        interests: Array.isArray(p.interests)
          ? (p.interests as string[])
          : prev.interests,
      }));
    }
    loadExisting();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistDraft = async (
    nextStep: StepKey,
    markCompleted = false,
  ): Promise<boolean> => {
    setSaving(true);
    setError(null);

    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEYS.respondent,
        JSON.stringify(draft),
      );
    } catch {
      // Ignore storage errors
    }

    const birthYearNum = draft.birth_year.trim()
      ? Number.parseInt(draft.birth_year, 10)
      : null;

    const res = await apiRequest("/api/v1/respondent/profile", {
      method: "PATCH",
      body: JSON.stringify({
        ...(draft.display_alias.trim()
          ? { display_alias: draft.display_alias.trim() }
          : {}),
        onboarding_step: nextStep,
        onboarding_completed: markCompleted,
        birth_year: birthYearNum,
        age_confirmed_18_plus: draft.age_confirmed_18_plus,
        gender: draft.gender,
        region: draft.region,
        province: draft.province,
        education_level: draft.education_level,
        occupations: draft.occupations,
        income_range: draft.income_range,
        interests: draft.interests,
      }),
    });

    setSaving(false);

    if (!res.ok) {
      if (
        res.error.code === "ERR_BACKEND_NOT_CONFIGURED" ||
        res.error.code === "ERR_UNAUTHENTICATED"
      ) {
        setPreviewMode(true);
        return true;
      }
      if (res.error.code === "ERR_AGE_BELOW_MINIMUM") {
        setError("MVP รองรับผู้ตอบที่มีอายุ 18 ปีขึ้นไปเท่านั้น");
        return false;
      }
      setError("บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      return false;
    }

    return true;
  };

  const ageNum = draft.birth_year.trim()
    ? Number.parseInt(draft.birth_year, 10)
    : null;
  const ageCheck = evaluateSelfDeclaredAgeEligibility(
    Number.isFinite(ageNum) ? ageNum : null,
    draft.age_confirmed_18_plus,
  );

  const handleNext = async () => {
    if (step === "age" && !ageCheck.eligible) {
      setError("กรุณาระบุปีเกิด (ค.ศ.) และยืนยันว่าคุณมีอายุ 18 ปีขึ้นไป");
      return;
    }

    const nextIndex = Math.min(STEPS.length - 1, stepIndex + 1);
    const nextStep = STEPS[nextIndex] ?? "complete";
    const ok = await persistDraft(nextStep, step === "review");
    if (ok) {
      setStepIndex(nextIndex);
    }
  };

  const handleBack = () => {
    setError(null);
    if (stepIndex === 0) {
      router.push("/choose-role?switch=1");
      return;
    }
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const handleSaveExit = async () => {
    await persistDraft(step, false);
    router.replace("/respondent/home");
  };

  const completion = calculateRespondentCompletion({
    display_alias: draft.display_alias,
    age_confirmed_18_plus: draft.age_confirmed_18_plus,
    gender: draft.gender,
    region: draft.region,
    province: draft.province,
    education_level: draft.education_level,
    occupations: draft.occupations,
    income_range: draft.income_range,
    interests: draft.interests,
  });

  return (
    <OnboardingShell
      currentStep={stepIndex + 1}
      totalSteps={STEPS.length}
      onBack={step === "complete" ? undefined : handleBack}
      onSaveExit={step === "complete" ? undefined : handleSaveExit}
      saving={saving}
      exitHref="/respondent/home"
    >
      <div className="w-full space-y-8 text-center">
        {previewMode && (
          <div className="flex justify-center">
            <StatusBadge label="Preview Mode — บันทึกชั่วคราวในเบราว์เซอร์" tone="warning" />
          </div>
        )}

        {/* P1 — Age eligibility */}
        {step === "age" && (
          <div className="mx-auto max-w-md space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ยืนยันอายุขั้นต่ำ (18+)</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ในช่วง MVP ตอบดีเปิดรับผู้ตอบอายุ 18 ปีขึ้นไปเท่านั้น
                เพื่อหลีกเลี่ยงความซับซ้อนด้านจริยธรรมการวิจัยในผู้เยาว์
              </p>
            </div>

            <div className="space-y-4 text-left">
              <div className="space-y-1.5">
                <label htmlFor="alias" className="text-sm font-medium">
                  ชื่อที่แสดงในระบบ (ไม่จำเป็นต้องเป็นชื่อจริง)
                </label>
                <input
                  id="alias"
                  type="text"
                  value={draft.display_alias}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, display_alias: e.target.value }))
                  }
                  placeholder="เช่น Nida K."
                  className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2.5 text-sm outline-none focus:border-[var(--tb-text-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="birth-year" className="text-sm font-medium">
                  ปีเกิด (ค.ศ.)
                </label>
                <input
                  id="birth-year"
                  type="number"
                  inputMode="numeric"
                  min={1900}
                  max={new Date().getUTCFullYear()}
                  value={draft.birth_year}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, birth_year: e.target.value }))
                  }
                  placeholder="เช่น 2002"
                  className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2.5 text-sm outline-none focus:border-[var(--tb-text-primary)]"
                />
              </div>

              <label className="flex items-start gap-3 rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface-subtle)]/50 p-3.5 text-sm">
                <input
                  type="checkbox"
                  checked={draft.age_confirmed_18_plus}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      age_confirmed_18_plus: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 accent-[var(--tb-control-selected)]"
                />
                <span>
                  ฉันขอยืนยันว่ามีอายุ 18 ปีขึ้นไป (บันทึกเป็น{" "}
                  <strong>Self-declared Age</strong> ยังไม่ได้ยืนยันผ่าน e-KYC)
                </span>
              </label>
            </div>
          </div>
        )}

        {/* P2 — Gender (optional) */}
        {step === "gender" && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">เพศของคุณ (ไม่บังคับ)</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ใช้สำหรับจับคู่แบบสอบถามที่กำหนดคุณสมบัติตามกลุ่มตัวอย่าง คุณสามารถเลือกไม่ระบุได้
              </p>
            </div>
            <ChipSelect
              options={GENDER_OPTIONS}
              selected={draft.gender ? [draft.gender] : []}
              onChange={(vals) =>
                setDraft((d) => ({ ...d, gender: vals[0] ?? null }))
              }
            />
          </div>
        )}

        {/* P3 — Location */}
        {step === "location" && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ภูมิภาคและจังหวัดที่คุณอาศัยอยู่</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                เราไม่ขอที่อยู่บ้านแบบละเอียด ใช้เพียงระดับภูมิภาค/จังหวัดเพื่อการจับคู่
              </p>
            </div>
            <ChipSelect
              options={REGION_OPTIONS}
              selected={draft.region ? [draft.region] : []}
              onChange={(vals) =>
                setDraft((d) => ({ ...d, region: vals[0] ?? null }))
              }
            />
            <div className="border-t border-[var(--tb-border)] pt-6">
              <p className="mb-3 text-xs font-medium text-[var(--tb-text-secondary)]">
                เลือกจังหวัด (ค้นหาได้)
              </p>
              <ChipSelect
                options={PROVINCE_OPTIONS}
                selected={draft.province ? [draft.province] : []}
                onChange={(vals) =>
                  setDraft((d) => ({ ...d, province: vals[0] ?? null }))
                }
                searchable
                searchPlaceholder="ค้นหาจังหวัด..."
              />
            </div>
          </div>
        )}

        {/* P4 — Education */}
        {step === "education" && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ระดับการศึกษา (ไม่บังคับ)</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ช่วยให้แบบสอบถามด้านการศึกษาหรือวิชาการเข้าถึงกลุ่มตัวอย่างได้ตรงมากขึ้น
              </p>
            </div>
            <ChipSelect
              options={EDUCATION_OPTIONS}
              selected={draft.education_level ? [draft.education_level] : []}
              onChange={(vals) =>
                setDraft((d) => ({ ...d, education_level: vals[0] ?? null }))
              }
            />
          </div>
        )}

        {/* P5 — Occupation */}
        {step === "occupation" && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">อาชีพปัจจุบันของคุณ</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                เลือกได้สูงสุด 5 รายการ เพื่อเปิดโอกาสให้พบงานวิจัยที่เกี่ยวข้องกับสายงานของคุณ
              </p>
            </div>
            <ChipSelect
              options={OCCUPATION_OPTIONS}
              selected={draft.occupations}
              onChange={(vals) => setDraft((d) => ({ ...d, occupations: vals }))}
              multiple
              maxSelect={5}
              searchable
              searchPlaceholder="ค้นหาอาชีพ..."
            />
          </div>
        )}

        {/* P6 — Income range */}
        {step === "income" && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ช่วงรายได้ต่อเดือน (ไม่บังคับ)</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ใช้เป็นช่วงกว้างเท่านั้น ไม่ถามเงินเดือนจริงหรือยอดบัญชีธนาคาร สามารถข้ามได้
              </p>
            </div>
            <ChipSelect
              options={INCOME_RANGE_OPTIONS}
              selected={draft.income_range ? [draft.income_range] : []}
              onChange={(vals) =>
                setDraft((d) => ({ ...d, income_range: vals[0] ?? null }))
              }
            />
          </div>
        )}

        {/* P7 — Interests */}
        {step === "interests" && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ความสนใจและพฤติกรรมผู้บริโภค</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                เลือกหมวดที่สนใจได้หลายข้อ เพื่อแนะนำแบบสอบถามที่เหมาะกับคุณ
              </p>
            </div>
            <ChipSelect
              options={INTEREST_OPTIONS}
              selected={draft.interests}
              onChange={(vals) => setDraft((d) => ({ ...d, interests: vals }))}
              multiple
              maxSelect={10}
              searchable
              searchPlaceholder="ค้นหาความสนใจ..."
            />
          </div>
        )}

        {/* P8 — Review profile */}
        {step === "review" && (
          <div className="space-y-6 text-left">
            <div className="space-y-2 text-center">
              <h1 className="text-2xl font-bold">ตรวจสอบข้อมูลโปรไฟล์</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ข้อมูลชื่อจริง อีเมล เบอร์โทร และปีเกิดจะ <strong>ไม่ถูกเปิดเผย</strong> ให้ผู้วิจัยเด็ดขาด
              </p>
            </div>

            <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
              {[
                {
                  idx: 0,
                  label: "อายุ (Self-declared)",
                  value: draft.birth_year
                    ? `เกิดปี ${draft.birth_year} (ยืนยัน 18+ แบบไม่ผ่าน e-KYC)`
                    : "ยังไม่ระบุ",
                },
                { idx: 1, label: "เพศ", value: labelOf(GENDER_OPTIONS, draft.gender) },
                {
                  idx: 2,
                  label: "พื้นที่",
                  value: `${labelOf(REGION_OPTIONS, draft.region)} / ${labelOf(PROVINCE_OPTIONS, draft.province)}`,
                },
                {
                  idx: 3,
                  label: "การศึกษา",
                  value: labelOf(EDUCATION_OPTIONS, draft.education_level),
                },
                {
                  idx: 4,
                  label: "อาชีพ",
                  value:
                    draft.occupations.length > 0
                      ? draft.occupations
                          .map((v) => labelOf(OCCUPATION_OPTIONS, v))
                          .join(", ")
                      : "ข้าม / ยังไม่ระบุ",
                },
                {
                  idx: 5,
                  label: "ช่วงรายได้",
                  value: labelOf(INCOME_RANGE_OPTIONS, draft.income_range),
                },
                {
                  idx: 6,
                  label: "ความสนใจ",
                  value:
                    draft.interests.length > 0
                      ? draft.interests
                          .map((v) => labelOf(INTEREST_OPTIONS, v))
                          .join(", ")
                      : "ข้าม / ยังไม่ระบุ",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-start justify-between gap-4 px-5 py-3.5 text-sm"
                >
                  <div>
                    <p className="text-xs text-[var(--tb-text-secondary)]">
                      {row.label}
                    </p>
                    <p className="mt-0.5 font-medium">{row.value}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStepIndex(row.idx)}
                    className="shrink-0 text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
                  >
                    แก้ไข
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* P9 — Complete */}
        {step === "complete" && (
          <div className="mx-auto max-w-md space-y-6">
            <div className="flex justify-center">
              <StatusBadge
                label={`ความครบถ้วนโปรไฟล์ ${completion.completedSteps}/${completion.totalSteps} (${completion.percent}%)`}
                tone="accent"
              />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ตั้งค่าโปรไฟล์เรียบร้อยแล้ว</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                คุณสามารถแก้ไขข้อมูลหรือเพิ่มเติมในภายหลังได้ทุกเมื่อ
                ความครบถ้วนของโปรไฟล์จะช่วยเพิ่มโอกาสจับคู่แบบสอบถามที่เหมาะกับคุณ
                (แยกต่างหากจากการยืนยันตัวตน e-KYC)
              </p>
            </div>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => router.replace("/respondent/home")}
                className="w-full rounded-xl bg-[var(--tb-control-selected)] px-6 py-2.5 text-sm font-medium text-[var(--tb-control-selected-text)]"
              >
                เข้าสู่หน้าแรกผู้ตอบแบบสอบถาม →
              </button>
              <button
                type="button"
                onClick={() => router.replace("/respondent/profile")}
                className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-6 py-2.5 text-sm font-medium text-[var(--tb-text-primary)] hover:bg-[var(--tb-surface-subtle)]"
              >
                ดูโปรไฟล์ผู้ตอบแบบสอบถาม
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-sm text-[var(--tb-danger)]">{error}</p>}

        {step !== "complete" && (
          <div className="flex flex-col items-center gap-3 pt-2">
            <button
              type="button"
              disabled={saving || (step === "age" && !ageCheck.eligible)}
              onClick={handleNext}
              className="w-full max-w-xs rounded-xl bg-[var(--tb-control-selected)] px-6 py-2.5 text-sm font-medium text-[var(--tb-control-selected-text)] transition disabled:opacity-40"
            >
              {saving
                ? "กำลังบันทึก..."
                : step === "review"
                  ? "ยืนยันและบันทึกโปรไฟล์"
                  : "ดำเนินการต่อ"}
            </button>
            {["gender", "education", "income"].includes(step) && (
              <button
                type="button"
                onClick={handleNext}
                className="text-xs text-[var(--tb-text-secondary)] hover:text-[var(--tb-text-primary)]"
              >
                ข้ามขั้นตอนนี้
              </button>
            )}
          </div>
        )}
      </div>
    </OnboardingShell>
  );
}
