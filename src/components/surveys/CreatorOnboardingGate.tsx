"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest } from "@/lib/api/client";
import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from "@/modules/profiles/options";

interface CreatorOnboardingGateProps {
  initialHasSeenOnboarding: boolean;
}

export function CreatorOnboardingGate({
  initialHasSeenOnboarding,
}: CreatorOnboardingGateProps) {
  const router = useRouter();
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(
    initialHasSeenOnboarding,
  );
  const [acknowledging, setAcknowledging] = useState(false);

  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>(
    RESEARCH_CATEGORY_OPTIONS[0]?.value ?? "consumer_behavior",
  );
  const [researcherType, setResearcherType] = useState<string>("individual");
  const [institutionName, setInstitutionName] = useState("");
  const [advisorName, setAdvisorName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAcceptOnboarding() {
    setAcknowledging(true);
    await apiRequest("/api/v1/me", {
      method: "PATCH",
      body: JSON.stringify({ hasSeenCreatorOnboarding: true }),
    });
    setHasSeenOnboarding(true);
    setAcknowledging(false);
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const res = await apiRequest<{ project: { id: string } }>("/api/v1/my-surveys", {
      method: "POST",
      body: JSON.stringify({
        title,
        objective,
        description,
        category,
        researcher_type: researcherType,
        institution_name: institutionName.trim() || null,
        advisor_name: advisorName.trim() || null,
      }),
    });

    setSubmitting(false);

    if (!res.ok) {
      setError("ไม่สามารถสร้างโครงการได้ กรุณาตรวจสอบข้อมูล (หัวข้ออย่างน้อย 3 ตัวอักษร, วัตถุประสงค์อย่างน้อย 5 ตัวอักษร)");
      return;
    }

    router.push(`/my-surveys/${res.data.project.id}`);
  }

  if (!hasSeenOnboarding) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 sm:p-8">
        <div className="space-y-4">
          <span className="inline-block rounded-full bg-[var(--tb-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--tb-brand-accent)]">
            ยินดีต้อนรับสู่โหมดสร้างแบบสอบถาม
          </span>
          <h1 className="text-xl font-bold">
            ใช้บัญชี TobDee เดิมของคุณได้ทันที
          </h1>
          <p className="text-sm leading-relaxed text-[var(--tb-text-secondary)]">
            คุณสามารถใช้บัญชี TobDee เดิมของคุณในการสร้างแบบสอบถามและเก็บข้อมูลได้ โดยไม่จำเป็นต้องสมัครสมาชิกใหม่หรือสลับบัญชี
          </p>
          <ul className="space-y-1.5 rounded-xl bg-[var(--tb-surface-subtle)] p-4 text-xs text-[var(--tb-text-secondary)]">
            <li>• กำหนดกลุ่มเป้าหมาย จำนวนผู้ตอบ และค่าตอบแทน (Reward) ได้เอง</li>
            <li>• มีระบบ AI Questionnaire Checker &amp; AI Ethics Screening ช่วยตรวจคุณภาพ</li>
            <li>• ข้อมูลโครงการ หน่วยงาน และเอกสารจริยธรรมจะถูกแยกเก็บเป็นรายโครงการ</li>
          </ul>
          <button
            type="button"
            disabled={acknowledging}
            onClick={handleAcceptOnboarding}
            className="w-full rounded-xl bg-[var(--tb-brand-accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {acknowledging ? "กำลังดำเนินการ..." : "เริ่มสร้างแบบสอบถาม"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleCreateProject}
      className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6"
    >
      <div>
        <h1 className="text-xl font-bold">สร้างแบบสอบถาม / โครงการวิจัยใหม่</h1>
        <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
          ข้อมูลผู้วิจัย หน่วยงาน และเอกสารจริยธรรมจะถูกจัดเก็บเฉพาะสำหรับโครงการนี้
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label className="block text-xs font-medium">ชื่อแบบสอบถาม / โครงการ *</label>
        <input
          type="text"
          required
          minLength={3}
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="เช่น พฤติกรรมการซื้อกาแฟของคนทำงานในกรุงเทพฯ"
          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium">วัตถุประสงค์ของการเก็บข้อมูล *</label>
        <textarea
          required
          minLength={5}
          maxLength={2000}
          rows={3}
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          placeholder="ระบุวัตถุประสงค์และการนำข้อมูลไปใช้"
          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label className="block text-xs font-medium">รายละเอียดเพิ่มเติมสำหรับผู้ตอบ</label>
        <textarea
          rows={2}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="คำอธิบายสั้นๆ ที่ผู้ตอบจะเห็นก่อนเริ่มทำแบบสอบถาม"
          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium">หมวดหมู่ *</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3 py-2 text-sm"
          >
            {RESEARCH_CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium">บทบาทในโครงการนี้</label>
          <select
            value={researcherType}
            onChange={(e) => setResearcherType(e.target.value)}
            className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3 py-2 text-sm"
          >
            <option value="individual">ผู้ใช้งานทั่วไป / อิสระ</option>
            {RESEARCHER_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium">หน่วยงาน / สถาบัน (ถ้ามี)</label>
          <input
            type="text"
            maxLength={200}
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="เช่น คณะพาณิชยศาสตร์ / บริษัท ..."
            className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium">อาจารย์ที่ปรึกษา / ผู้รับผิดชอบ (ถ้ามี)</label>
          <input
            type="text"
            maxLength={200}
            value={advisorName}
            onChange={(e) => setAdvisorName(e.target.value)}
            placeholder="ชื่ออาจารย์ที่ปรึกษา (สำหรับงานวิจัย/วิทยานิพนธ์)"
            className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[var(--tb-brand-accent)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "กำลังสร้างโครงการ..." : "สร้างโครงการและไปต่อ →"}
        </button>
      </div>
    </form>
  );
}
