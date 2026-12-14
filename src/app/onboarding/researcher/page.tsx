"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ChipSelect } from "@/components/profile-ui/ChipSelect";
import { OnboardingShell } from "@/components/profile-ui/OnboardingShell";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest, DRAFT_STORAGE_KEYS } from "@/lib/api/client";
import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from "@/modules/profiles/options";

interface ResearcherDraft {
  display_name: string;
  researcher_type: string;
  institution_name: string;
  research_categories: string[];
  bio: string;
}

const INITIAL_DRAFT: ResearcherDraft = {
  display_name: "",
  researcher_type: "student",
  institution_name: "",
  research_categories: [],
  bio: "",
};

export default function ResearcherOnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ResearcherDraft>(INITIAL_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DRAFT_STORAGE_KEYS.researcher);
      if (saved) {
        setDraft((prev) => ({ ...prev, ...(JSON.parse(saved) as Partial<ResearcherDraft>) }));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSave = async (goToProfile: boolean) => {
    setSaving(true);
    setError(null);

    try {
      window.localStorage.setItem(
        DRAFT_STORAGE_KEYS.researcher,
        JSON.stringify(draft),
      );
    } catch {
      // Ignore storage errors
    }

    const res = await apiRequest("/api/v1/researcher/profile", {
      method: "PATCH",
      body: JSON.stringify({
        display_name: draft.display_name.trim() || "ผู้วิจัยใหม่",
        researcher_type: draft.researcher_type,
        institution_name: draft.institution_name.trim() || null,
        research_categories: draft.research_categories,
        bio: draft.bio.trim() || null,
      }),
    });

    setSaving(false);

    if (!res.ok) {
      if (
        res.error.code === "ERR_BACKEND_NOT_CONFIGURED" ||
        res.error.code === "ERR_UNAUTHENTICATED"
      ) {
        setPreviewMode(true);
        if (goToProfile) router.replace("/researcher/home");
        else setStep((s) => Math.min(3, s + 1));
        return;
      }
      setError("ไม่สามารถบันทึกโปรไฟล์ผู้วิจัยได้ กรุณาลองใหม่");
      return;
    }

    if (goToProfile) {
      router.replace("/researcher/home");
    } else {
      setStep((s) => Math.min(3, s + 1));
    }
  };

  return (
    <OnboardingShell
      currentStep={step + 1}
      totalSteps={4}
      onBack={() => (step === 0 ? router.push("/choose-role?switch=1") : setStep(step - 1))}
      onSaveExit={() => handleSave(true)}
      saving={saving}
      exitHref="/researcher/home"
    >
      <div className="w-full space-y-8 text-center">
        {previewMode && (
          <div className="flex justify-center">
            <StatusBadge label="Preview Mode — บันทึกชั่วคราวในเบราว์เซอร์" tone="warning" />
          </div>
        )}

        {step === 0 && (
          <div className="mx-auto max-w-md space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ข้อมูลผู้สร้างแบบสอบถาม</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ระบุชื่อหรือหน่วยงานที่ต้องการให้แสดงในโปรไฟล์ผู้วิจัย
              </p>
            </div>

            <div className="space-y-4 text-left">
              <div className="space-y-1.5">
                <label htmlFor="res-name" className="text-sm font-medium">
                  ชื่อที่แสดง / ทีมวิจัย
                </label>
                <input
                  id="res-name"
                  type="text"
                  value={draft.display_name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, display_name: e.target.value }))
                  }
                  placeholder="เช่น ทีมวิจัยปริญญาโท คณะบริหารฯ"
                  className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2.5 text-sm outline-none focus:border-[var(--tb-text-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="res-inst" className="text-sm font-medium">
                  สถาบัน / องค์กร (ไม่บังคับ)
                </label>
                <input
                  id="res-inst"
                  type="text"
                  value={draft.institution_name}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, institution_name: e.target.value }))
                  }
                  placeholder="เช่น มหาวิทยาลัย..."
                  className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-2.5 text-sm outline-none focus:border-[var(--tb-text-primary)]"
                />
                <p className="text-xs text-[var(--tb-text-secondary)]">
                  ระบบจะแสดงสถานะเป็น <strong>ยังไม่ยืนยันสถาบัน (Unverified)</strong> จนกว่าจะตรวจสอบหลักฐาน
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ประเภทผู้วิจัยของคุณ</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ในช่วง Closed Beta ทุกโครงการจะผ่านการตรวจโดย Admin ก่อนเผยแพร่
              </p>
            </div>
            <ChipSelect
              options={RESEARCHER_TYPE_OPTIONS}
              selected={[draft.researcher_type]}
              onChange={(vals) =>
                setDraft((d) => ({
                  ...d,
                  researcher_type: vals[0] ?? "student",
                }))
              }
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">ประเภทงานวิจัยที่สนใจเก็บข้อมูล</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                เลือกได้เฉพาะหมวดที่ตอบดีรองรับใน MVP (ไม่รับการทดลองทางคลินิก ผู้เยาว์ หรือข้อมูลสุขภาพจิตความเสี่ยงสูง)
              </p>
            </div>
            <ChipSelect
              options={RESEARCH_CATEGORY_OPTIONS}
              selected={draft.research_categories}
              onChange={(vals) =>
                setDraft((d) => ({ ...d, research_categories: vals }))
              }
              multiple
            />
          </div>
        )}

        {step === 3 && (
          <div className="mx-auto max-w-md space-y-6">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold">คำอธิบายงานวิจัยโดยย่อ</h1>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                ข้อมูลนี้ไม่ได้เป็นการอนุมัติจริยธรรมการวิจัย (Ethics Approval)
              </p>
            </div>
            <textarea
              rows={4}
              value={draft.bio}
              onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
              placeholder="เล่าสั้น ๆ เกี่ยวกับหัวข้อหรือขอบเขตงานวิจัยของคุณ..."
              className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-4 py-3 text-sm outline-none focus:border-[var(--tb-text-primary)]"
            />
          </div>
        )}

        {error && <p className="text-sm text-[var(--tb-danger)]">{error}</p>}

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            disabled={saving || (step === 0 && !draft.display_name.trim())}
            onClick={() => handleSave(step === 3)}
            className="w-full max-w-xs rounded-xl bg-[var(--tb-control-selected)] px-6 py-2.5 text-sm font-medium text-[var(--tb-control-selected-text)] disabled:opacity-40"
          >
            {saving
              ? "กำลังบันทึก..."
              : step === 3
                ? "บันทึกและเข้าหน้าแรกผู้วิจัย →"
                : "ดำเนินการต่อ"}
          </button>
          {step === 3 && (
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                await handleSave(false);
                router.replace("/researcher/profile");
              }}
              className="w-full max-w-xs rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-6 py-2.5 text-sm font-medium text-[var(--tb-text-primary)] hover:bg-[var(--tb-surface-subtle)] disabled:opacity-40"
            >
              ดูโปรไฟล์ผู้วิจัย
            </button>
          )}
        </div>
      </div>
    </OnboardingShell>
  );
}
