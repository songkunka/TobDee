"use client";

import React, { useEffect, useState } from "react";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest } from "@/lib/api/client";

interface ErasureRequestItem {
  id: string;
  status: string;
  created_at: string;
}

export default function RespondentPrivacyPage() {
  const [erasureMessage, setErasureMessage] = useState<string | null>(null);
  const [erasureLoading, setErasureLoading] = useState(false);
  const [requests, setRequests] = useState<ErasureRequestItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await apiRequest<{ requests: ErasureRequestItem[] }>(
        "/api/v1/privacy/erasure-requests",
      );
      if (!cancelled && res.ok) {
        setRequests(res.data.requests);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRequestErasure = async () => {
    setErasureLoading(true);
    setErasureMessage(null);
    const res = await apiRequest<{ request: ErasureRequestItem }>(
      "/api/v1/privacy/erasure-requests",
      {
        method: "POST",
        body: JSON.stringify({ notes: "Submitted from respondent privacy page" }),
      },
    );
    setErasureLoading(false);

    if (res.ok) {
      setErasureMessage("บันทึกคำขอลบข้อมูล (PDPA) เรียบร้อยแล้ว");
      if (res.data?.request) {
        setRequests((prev) => [res.data.request, ...prev]);
      }
      return;
    }

    if (res.error.code === "ERR_UNAUTHENTICATED") {
      setErasureMessage("กรุณาเข้าสู่ระบบใหม่ก่อนส่งคำขอลบข้อมูล");
      return;
    }
    setErasureMessage("ไม่สามารถส่งคำขอได้ กรุณาลองใหม่");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">ความเป็นส่วนตัว &amp; PDPA</h1>
        <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
          ตอบดีออกแบบระบบให้แยกข้อมูลส่วนตัวออกจากคำตอบแบบสอบถามตั้งแต่ต้น (Privacy by Design)
        </p>
      </div>

      <div className="space-y-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="space-y-2 text-sm text-[var(--tb-text-secondary)]">
          <p className="font-semibold text-[var(--tb-text-primary)]">
            นโยบายการลบข้อมูล 3 ระดับ (PDPA Right to Erasure)
          </p>
          <p>• Tier 1: ลบ Identity Vault และข้อมูลส่วนบุคคลที่ระบุตัวตนได้ทันทีเมื่อปิดคำขอ</p>
          <p>• Tier 2: ตัดความเชื่อมโยง Pseudonym ID จากคำตอบแบบสอบถามอย่างถาวร</p>
          <p>• Tier 3: เก็บเฉพาะข้อมูลบัญชีการเงินขั้นต่ำที่กฎหมายกำหนดเป็นระยะเวลาจำกัด</p>
        </div>

        <div className="border-t border-[var(--tb-border)] pt-4">
          <button
            type="button"
            disabled={erasureLoading}
            onClick={handleRequestErasure}
            className="rounded-xl border border-[var(--tb-danger)] px-4 py-2 text-xs font-medium text-[var(--tb-danger)] transition hover:bg-[var(--tb-danger)]/5 disabled:opacity-50"
          >
            {erasureLoading ? "กำลังส่งคำขอ..." : "ส่งคำขอลบข้อมูล / ลบบัญชี"}
          </button>
          {erasureMessage && (
            <p className="mt-2 text-xs text-[var(--tb-text-secondary)]">{erasureMessage}</p>
          )}
        </div>
      </div>

      {requests.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">ประวัติคำขอลบข้อมูล</h2>
          <div className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between px-5 py-3.5 text-sm"
              >
                <div>
                  <p className="font-medium">คำขอ #{req.id.slice(0, 8)}</p>
                  <p className="text-xs text-[var(--tb-text-secondary)]">
                    {new Date(req.created_at).toLocaleDateString("th-TH")}
                  </p>
                </div>
                <StatusBadge label={req.status} tone="neutral" />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
