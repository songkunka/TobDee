"use client";

import React, { useEffect, useState } from "react";
import { Loading, LoadError } from '@/components/profile-ui/WorkspaceUI';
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
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [requests, setRequests] = useState<ErasureRequestItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await apiRequest<{ requests: ErasureRequestItem[] }>(
        "/api/v1/privacy/erasure-requests",
      );
      if (cancelled) return;
      setLoadState(res.ok ? 'ready' : 'error');
      if (res.ok) {
        setRequests(res.data.requests);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRequestErasure = async () => {
    if (!window.confirm('ต้องการส่งคำขอลบข้อมูลบัญชีให้ตรวจสอบหรือไม่?')) return;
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
        <p className="mt-0.5 text-sm text-[var(--tb-text-secondary)]">
          ตอบดีออกแบบระบบให้แยกข้อมูลส่วนตัวออกจากคำตอบแบบสอบถามตั้งแต่ต้น (Privacy by Design)
        </p>
      </div>

      <div className="space-y-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <div className="space-y-2 text-sm text-[var(--tb-text-secondary)]">
          <p className="font-semibold text-[var(--tb-text-primary)]">
            การขอลบข้อมูลส่วนบุคคล
          </p>
          <p>ระบบจะตรวจคำขอและรายการค้างก่อนดำเนินการ การส่งคำขอยังไม่ทำให้บัญชีถูกลบทันที</p>
          <p>เมื่อดำเนินการ ระบบจะแยกคำตอบออกจากข้อมูลที่ระบุตัวคุณและเก็บประวัติการเงินเฉพาะส่วนที่จำเป็น</p>
        </div>

        <div className="border-t border-[var(--tb-border)] pt-4">
          <button
            type="button"
            disabled={erasureLoading || loadState !== 'ready'}
            onClick={handleRequestErasure}
            className="rounded-xl border border-[var(--tb-danger)] px-4 py-2 text-sm font-medium text-[var(--tb-danger)] transition hover:bg-[var(--tb-danger)]/5 disabled:opacity-50"
          >
            {erasureLoading ? "กำลังส่งคำขอ..." : "ส่งคำขอลบข้อมูล"}
          </button>
          {erasureMessage && (
            <p role="status" className="mt-2 text-sm text-[var(--tb-text-secondary)]">{erasureMessage}</p>
          )}
        </div>
      </div>

      {loadState === 'loading' ? <Loading /> : loadState === 'error' ? <LoadError label="ประวัติคำขอ" /> : !requests.length ? <p className="td-muted">ยังไม่มีคำขอลบข้อมูล</p> : (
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
                  <p className="text-sm text-[var(--tb-text-secondary)]">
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
