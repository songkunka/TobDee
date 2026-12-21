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
    setError(null);
    const result = await apiRequest<{ user: { hasSeenCreatorOnboarding: boolean } }>("/api/v1/me", {
      method: "PATCH",
      body: JSON.stringify({ hasSeenCreatorOnboarding: true }),
    });
    if (result.ok && result.data.user.hasSeenCreatorOnboarding) setHasSeenOnboarding(true);
    else setError(!result.ok && result.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
      ? 'ไม่สามารถบันทึกขั้นตอนนี้ได้ในขณะนี้ กรุณาลองอีกครั้ง' : 'บันทึกขั้นตอนนี้ไม่ได้ กรุณาลองอีกครั้ง');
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

    if (!res.ok) {
      setSubmitting(false);
      setError(res.error.code === 'ERR_BACKEND_NOT_CONFIGURED'
        ? 'ไม่สามารถสร้างโครงการได้ในขณะนี้ กรุณาลองใหม่ภายหลัง' : "ไม่สามารถสร้างโครงการได้ กรุณาตรวจสอบข้อมูล (หัวข้ออย่างน้อย 3 ตัวอักษร, วัตถุประสงค์อย่างน้อย 5 ตัวอักษร)");
      return;
    }

    router.push(`/my-surveys/${res.data.project.id}/edit`);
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
            <li>• ตั้งชื่อโครงการ ระบุวัตถุประสงค์ และเลือกหมวดหมู่</li>
            <li>• กำหนดกลุ่มเป้าหมาย โควตา และค่าตอบแทนได้อย่างยืดหยุ่น</li>
            <li>• ข้อมูลโครงการ หน่วยงาน และเอกสารจริยธรรมจะถูกแยกเก็บเป็นรายโครงการ</li>
          </ul>
          {error && <p role="alert">{error}</p>}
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
        <h1 className="text-xl font-bold">สร้างโครงการเก็บข้อมูล</h1>
        <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
          ตั้งชื่อ ระบุวัตถุประสงค์ และเลือกหมวดหมู่ จากนั้นไปเขียนคำถามด้วยตัวเอง
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="project-title" className="block text-sm font-medium">ชื่อแบบสอบถาม / โครงการ *</label>
        <input
          type="text"
          required
          minLength={3}
          maxLength={200}
          id="project-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="เช่น พฤติกรรมการซื้อกาแฟของคนทำงานในกรุงเทพฯ"
          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="project-objective" className="block text-sm font-medium">วัตถุประสงค์ของการเก็บข้อมูล *</label>
        <textarea
          required
          minLength={5}
          maxLength={2000}
          rows={3}
          id="project-objective"
          value={objective}
          onChange={(e) => setObjective(e.target.value)}
          placeholder="ระบุวัตถุประสงค์และการนำข้อมูลไปใช้"
          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="project-description" className="block text-sm font-medium">รายละเอียดเพิ่มเติมสำหรับผู้ตอบ</label>
        <textarea
          rows={2}
          maxLength={2000}
          id="project-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="คำอธิบายสั้นๆ ที่ผู้ตอบจะเห็นก่อนเริ่มทำแบบสอบถาม"
          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="project-category" className="block text-sm font-medium">หมวดหมู่ *</label>
          <select
            id="project-category"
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
          <label htmlFor="project-researcherType" className="block text-sm font-medium">บทบาทในโครงการนี้</label>
          <select
            id="project-researcherType"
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
          <label htmlFor="project-institutionName" className="block text-sm font-medium">หน่วยงาน / สถาบัน (ถ้ามี)</label>
          <input
            type="text"
            maxLength={200}
            id="project-institutionName"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
            placeholder="เช่น คณะพาณิชยศาสตร์ / บริษัท ..."
            className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] px-3.5 py-2 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="project-advisorName" className="block text-sm font-medium">อาจารย์ที่ปรึกษา / ผู้รับผิดชอบ (ถ้ามี)</label>
          <input
            type="text"
            maxLength={200}
            id="project-advisorName"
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
          {submitting ? "กำลังสร้างโครงการ..." : "สร้างโครงการและเขียนคำถาม →"}
        </button>
      </div>
    </form>
  );
}
