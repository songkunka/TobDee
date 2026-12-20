"use client";

import React, { useEffect, useState } from "react";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest } from "@/lib/api/client";

export interface HistoryItem {
  id: string;
  survey_id: string;
  status: string;
  started_at: string;
  submitted_at: string | null;
  rejected_notified_at: string | null;
  appeal_deadline_at: string | null;
  reward_satang_snapshot: number | null;
  surveys?: {
    id: string;
    research_projects?: {
      id: string;
      title: string;
      category: string;
    } | null;
  } | null;
  quality_flags?: Array<{
    reason_code: string;
    note: string | null;
    created_at: string;
  }>;
  appeals?: Array<{
    id: string;
    status: string;
    statement: string;
    created_at: string;
  }>;
}

interface HistoryClientProps {
  initialHistory: HistoryItem[];
  initialError?: string | null;
}

export function HistoryClient({
  initialHistory,
  initialError = null,
}: HistoryClientProps) {
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(initialError);
  const [history, setHistory] = useState<HistoryItem[]>(initialHistory);

  useEffect(() => {
    setHistory(initialHistory);
    setLoadError(initialError);
  }, [initialHistory, initialError]);
  const [appealTargetId, setAppealTargetId] = useState<string | null>(null);
  const [appealStatement, setAppealStatement] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function loadHistory() {
    setLoading(true);
    setLoadError(null);
    const res = await apiRequest<{ history: HistoryItem[] }>("/api/v1/history");
    if (res.ok) {
      setHistory(res.data.history);
    } else {
      setLoadError("ไม่สามารถโหลดประวัติการตอบแบบสอบถามได้ กรุณาลองใหม่อีกครั้ง");
    }
    setLoading(false);
  }

  async function submitAppeal(responseId: string) {
    if (appealStatement.trim().length < 10) {
      setFeedback("กรุณาระบุเหตุผลในการอุทธรณ์อย่างน้อย 10 ตัวอักษร");
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const res = await apiRequest(`/api/v1/responses/${responseId}/appeal`, {
      method: "POST",
      body: JSON.stringify({ statement: appealStatement.trim() }),
    });
    setSubmitting(false);
    if (res.ok) {
      setAppealTargetId(null);
      setAppealStatement("");
      setFeedback("ส่งคำร้องอุทธรณ์เรียบร้อยแล้ว");
      await loadHistory();
    } else {
      setFeedback("ไม่สามารถส่งคำร้องอุทธรณ์ได้ (อาจเกินระยะเวลาที่กำหนด)");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">ประวัติการตอบแบบสอบถาม</h1>
        <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
          ตรวจสอบสถานะคำตอบ เหตุผลการประเมิน และยื่นอุทธรณ์ภายในระยะเวลาที่กำหนดหลังได้รับแจ้งผล
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface-subtle)] px-4 py-3 text-xs">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-xs text-[var(--tb-text-secondary)]">
          กำลังโหลดประวัติการตอบ...
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-5 text-xs text-red-700 sm:flex-row sm:items-center">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadHistory}
            className="rounded-xl border border-red-300 bg-white px-3 py-1.5 font-medium text-red-700 hover:bg-red-50"
          >
            ลองใหม่อีกครั้ง
          </button>
        </div>
      ) : history.length === 0 ? (
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center text-xs text-[var(--tb-text-secondary)]">
          ยังไม่มีประวัติการตอบแบบสอบถาม
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((item) => {
            const title = item.surveys?.research_projects?.title ?? "แบบสอบถาม";
            const reward = ((item.reward_satang_snapshot ?? 0) / 100).toFixed(0);
            const canAppeal =
              item.status === "REJECTED_APPEALABLE" &&
              item.appeal_deadline_at &&
              Date.parse(item.appeal_deadline_at) > Date.now();
            const flag = item.quality_flags?.[0];

            return (
              <div
                key={item.id}
                className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
                      เริ่มทำ: {new Date(item.started_at).toLocaleString("th-TH")} · Reward {reward} THB
                    </p>
                  </div>
                  <StatusBadge
                    label={item.status}
                    tone={
                      item.status === "APPROVED"
                        ? "success"
                        : item.status.startsWith("REJECTED")
                          ? "danger"
                          : "neutral"
                    }
                  />
                </div>

                {flag && (
                  <div className="rounded-xl bg-[var(--tb-surface-subtle)] p-3 text-xs">
                    <p className="font-medium">เหตุผลที่ถูกตรวจสอบ: {flag.reason_code}</p>
                    {flag.note && (
                      <p className="mt-0.5 text-[var(--tb-text-secondary)]">{flag.note}</p>
                    )}
                  </div>
                )}

                {canAppeal && (
                  <div className="space-y-2 border-t border-[var(--tb-border)] pt-3">
                    <p className="text-xs text-[var(--tb-text-secondary)]">
                      สามารถยื่นอุทธรณ์ได้ถึง:{" "}
                      {new Date(item.appeal_deadline_at as string).toLocaleString("th-TH")}
                    </p>
                    {appealTargetId === item.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={appealStatement}
                          onChange={(e) => setAppealStatement(e.target.value)}
                          placeholder="อธิบายเหตุผลหรือรายละเอียดเพิ่มเติม (อย่างน้อย 10 ตัวอักษร)"
                          className="w-full rounded-xl border border-[var(--tb-border)] bg-[var(--tb-background)] p-3 text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => submitAppeal(item.id)}
                            className="rounded-xl bg-[var(--tb-brand-accent)] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                          >
                            {submitting ? "กำลังส่ง..." : "ส่งคำร้องอุทธรณ์"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppealTargetId(null)}
                            className="rounded-xl border border-[var(--tb-border)] px-3 py-1.5 text-xs"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAppealTargetId(item.id)}
                        className="rounded-xl border border-[var(--tb-brand-accent)] px-3 py-1.5 text-xs font-medium text-[var(--tb-brand-accent)]"
                      >
                        ยื่นอุทธรณ์ผลการประเมิน
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
