"use client";

import { PolicyLinks } from "@/components/layout/PolicyLinks";
import React, { useState } from "react";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest } from "@/lib/api/client";

export interface ErasureRequestItem {
  id: string;
  status: string;
  created_at: string;
}

interface PrivacySettingsClientProps {
  initialRequests: ErasureRequestItem[];
}

export function PrivacySettingsClient({
  initialRequests,
}: PrivacySettingsClientProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [erasureMessage, setErasureMessage] = useState<string | null>(null);
  const [erasureLoading, setErasureLoading] = useState(false);
  const [requests, setRequests] = useState<ErasureRequestItem[]>(initialRequests);

  const handleRequestErasure = async () => {
    if (!confirmed || erasureLoading) return;
    setErasureLoading(true);
    setErasureMessage(null);
    const res = await apiRequest<{ request: ErasureRequestItem }>(
      "/api/v1/privacy/erasure-requests",
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    );
    setErasureLoading(false);

    if (res.ok) {
      setConfirmed(false);
      setErasureMessage("รับคำขอแล้ว ข้อมูลยังไม่ได้ถูกลบ โปรดตรวจสถานะด้านล่าง");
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
          ตรวจคำขอของคุณและอ่านนโยบายก่อนตัดสินใจ
        </p>
      </div>

      <div className="space-y-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="space-y-2 text-sm text-[var(--tb-text-secondary)]">
          <p className="font-semibold text-[var(--tb-text-primary)]">
            ก่อนขอลบข้อมูลและปิดบัญชี
          </p>
          <p>ระบบจะตรวจคำตอบที่รอตรวจ ข้อโต้แย้ง และรายการค้าง การส่งคำขอไม่ได้ลบข้อมูลทันที เมื่อปิดบัญชีคุณอาจเข้าถึงงานและร่างเดิมไม่ได้ บันทึกที่จำเป็นต่อการตรวจสอบหรือปฏิบัติตามกฎหมายอาจยังคงอยู่</p>
          <label className="flex items-start gap-3 py-2">
            <input type="checkbox" checked={confirmed} disabled={erasureLoading}
              onChange={e => setConfirmed(e.target.checked)} className="mt-0.5 size-5 shrink-0" />
            ฉันเข้าใจผลกระทบและต้องการส่งคำขอลบข้อมูลบัญชีนี้
          </label>
        </div>

        <div className="border-t border-[var(--tb-border)] pt-4">
          <button
            type="button"
            disabled={!confirmed || erasureLoading}
            onClick={handleRequestErasure}
            className="rounded-xl border border-[var(--tb-danger)] px-4 py-2 text-xs font-medium text-[var(--tb-danger)] transition hover:bg-[var(--tb-danger)]/5 disabled:opacity-50"
          >
            {erasureLoading ? "กำลังส่งคำขอ..." : "ส่งคำขอลบข้อมูลบัญชี"}
          </button>
          {erasureMessage && (
            <p role="status" className="mt-2 text-xs text-[var(--tb-text-secondary)]">{erasureMessage}</p>
          )}
        </div>
      </div>

      <PolicyLinks />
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
