"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OnboardingShell } from "@/components/profile-ui/OnboardingShell";
import { apiRequest } from "@/lib/api/client";
import { logoutAction } from "@/features/auth/actions";

type RoleStep = "r3" | "r4";
type SelectedRole = "respondent" | "researcher";

interface RoleOnboardingSelectorProps {
  existingRoles: string[];
  isBackOffice?: boolean;
  isSwitchMode?: boolean;
}

export function RoleOnboardingSelector({
  existingRoles,
  isBackOffice = false,
  isSwitchMode = false,
}: RoleOnboardingSelectorProps) {
  const router = useRouter();

  const initialRoles = existingRoles.filter(
    (role): role is SelectedRole =>
      role === "respondent" || role === "researcher",
  );

  const [step, setStep] = useState<RoleStep>("r3");
  const [selectedRoles, setSelectedRoles] = useState<SelectedRole[]>(
    initialRoles.length > 0 ? initialRoles : ["respondent"],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleRole = (role: SelectedRole) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role],
    );
  };

  const handleRoleSubmit = async () => {
    if (selectedRoles.length === 0) {
      setError("กรุณาเลือกบทบาทอย่างน้อย 1 อย่าง");
      return;
    }

    setError(null);
    setSaving(true);

    const res = await apiRequest<{ roles: SelectedRole[] }>("/api/v1/me/roles", {
      method: "POST",
      body: JSON.stringify({ roles: selectedRoles }),
    });

    setSaving(false);

    if (!res.ok) {
      setError("ไม่สามารถบันทึกบทบาทได้ กรุณาลองใหม่อีกครั้ง");
      return;
    }

    if (
      isSwitchMode &&
      selectedRoles.length === 1 &&
      existingRoles.includes(selectedRoles[0])
    ) {
      router.replace(
        selectedRoles[0] === "researcher"
          ? "/researcher/home"
          : "/respondent/home",
      );
      return;
    }

    setStep("r4");
  };

  const stepIndex = step === "r3" ? 2 : 3;

  return (
    <OnboardingShell
      currentStep={stepIndex}
      totalSteps={3}
      onBack={step === "r4" ? () => setStep("r3") : undefined}
      rightAction={
        <form action={logoutAction}>
          <button
            type="submit"
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--tb-text-secondary)] transition hover:bg-[var(--tb-surface-subtle)] hover:text-[var(--tb-text-primary)]"
          >
            ออกจากระบบ
          </button>
        </form>
      }
    >
      {step === "r3" && (
        <div className="w-full max-w-lg space-y-6 text-center">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">คุณต้องการใช้งานตอบดีแบบใด?</h1>
            <p className="text-sm text-[var(--tb-text-secondary)]">
              เลือกได้มากกว่า 1 บทบาทในบัญชีเดียว ไม่ต้องสมัครซ้ำ
            </p>
          </div>

          <div className="grid gap-3 text-left sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={selectedRoles.includes("respondent")}
              onClick={() => toggleRole("respondent")}
              className={`rounded-2xl border p-5 transition ${
                selectedRoles.includes("respondent")
                  ? "border-[var(--tb-control-selected)] bg-[var(--tb-control-selected)] text-[var(--tb-control-selected-text)]"
                  : "border-[var(--tb-border)] bg-[var(--tb-surface)] hover:border-[var(--tb-text-secondary)]"
              }`}
            >
              <p className="text-base font-semibold">ตอบแบบสอบถาม</p>
              <p
                className={`mt-1 text-xs ${
                  selectedRoles.includes("respondent")
                    ? "text-white/80"
                    : "text-[var(--tb-text-secondary)]"
                }`}
              >
                เลือกงานที่ตรงโปรไฟล์และรับ Reward ตามเงื่อนไข
              </p>
            </button>

            <button
              type="button"
              aria-pressed={selectedRoles.includes("researcher")}
              onClick={() => toggleRole("researcher")}
              className={`rounded-2xl border p-5 transition ${
                selectedRoles.includes("researcher")
                  ? "border-[var(--tb-control-selected)] bg-[var(--tb-control-selected)] text-[var(--tb-control-selected-text)]"
                  : "border-[var(--tb-border)] bg-[var(--tb-surface)] hover:border-[var(--tb-text-secondary)]"
              }`}
            >
              <p className="text-base font-semibold">สร้างแบบสอบถามและเก็บข้อมูล</p>
              <p
                className={`mt-1 text-xs ${
                  selectedRoles.includes("researcher")
                    ? "text-white/80"
                    : "text-[var(--tb-text-secondary)]"
                }`}
              >
                สำหรับนักศึกษา นักวิจัย อาจารย์ และ SME
              </p>
            </button>
          </div>

          {error && <p className="text-xs text-[var(--tb-danger)]">{error}</p>}

          <button
            type="button"
            disabled={saving || selectedRoles.length === 0}
            onClick={handleRoleSubmit}
            className="w-full max-w-xs rounded-xl bg-[var(--tb-control-selected)] px-6 py-2.5 text-sm font-medium text-[var(--tb-control-selected-text)] disabled:opacity-40"
          >
            {saving ? "กำลังบันทึก..." : "ดำเนินการต่อ"}
          </button>

          {isBackOffice && (
            <div className="pt-2">
              <Link
                href="/admin"
                className="text-xs font-medium text-[var(--tb-text-secondary)] underline hover:text-[var(--tb-text-primary)]"
              >
                เข้าสู่พื้นที่ผู้ดูแลระบบ (Back Office) →
              </Link>
            </div>
          )}
        </div>
      )}

      {step === "r4" && (
        <div className="w-full max-w-md space-y-6 text-center">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">ยินดีต้อนรับสู่ตอบดี</h1>
            <p className="text-sm text-[var(--tb-text-secondary)]">
              ข้อมูลโปรไฟล์จะช่วยให้คุณจับคู่กับแบบสอบถามที่เหมาะสมมากขึ้น
              คุณสามารถข้ามข้อที่ไม่บังคับและแก้ไขได้ภายหลัง
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {selectedRoles.includes("respondent") && (
              <button
                type="button"
                onClick={() => router.replace("/onboarding/respondent")}
                className="w-full rounded-xl bg-[var(--tb-control-selected)] px-6 py-2.5 text-sm font-medium text-[var(--tb-control-selected-text)]"
              >
                เริ่มตั้งค่าโปรไฟล์ผู้ตอบแบบสอบถาม
              </button>
            )}
            {selectedRoles.includes("researcher") && (
              <button
                type="button"
                onClick={() => router.replace("/onboarding/researcher")}
                className={`w-full rounded-xl px-6 py-2.5 text-sm font-medium ${
                  selectedRoles.includes("respondent")
                    ? "border border-[var(--tb-border)] bg-[var(--tb-surface)] text-[var(--tb-text-primary)] hover:bg-[var(--tb-surface-subtle)]"
                    : "bg-[var(--tb-control-selected)] text-[var(--tb-control-selected-text)]"
                }`}
              >
                เริ่มตั้งค่าโปรไฟล์ผู้วิจัย
              </button>
            )}
            {selectedRoles.includes("respondent") && (
              <button
                type="button"
                onClick={() => router.replace("/respondent/home")}
                className="text-xs font-medium text-[var(--tb-text-secondary)] hover:text-[var(--tb-text-primary)]"
              >
                ข้ามไปหน้าแรกผู้ตอบ →
              </button>
            )}
            {!selectedRoles.includes("respondent") &&
              selectedRoles.includes("researcher") && (
                <button
                  type="button"
                  onClick={() => router.replace("/researcher/home")}
                  className="text-xs font-medium text-[var(--tb-text-secondary)] hover:text-[var(--tb-text-primary)]"
                >
                  ข้ามไปหน้าแรกผู้วิจัย →
                </button>
              )}
          </div>
        </div>
      )}
    </OnboardingShell>
  );
}
