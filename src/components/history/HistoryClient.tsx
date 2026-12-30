"use client";

import { DeeDee } from '@/components/brand/DeeDee';
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/profile-ui/WorkspaceUI";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/StateBlocks";
import { qualityFlagLabel } from "@/components/surveys/collector-meta";
import { illustration } from "@/components/surveys/illustration";
import { RESEARCH_CATEGORY_OPTIONS } from "@/modules/profiles/options";
import { filters, localDateTime, timeline, type Filter } from "./timeline";
import "./history.css";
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
    decision_note?: string | null;
    decided_at?: string | null;
    created_at: string;
  }>;
}

function appealStatusLabel(status: string): string {
  switch (status) {
    case "OPEN":
      return "อยู่ระหว่างพิจารณา";
    case "UPHELD":
      return "อุทธรณ์ผ่าน · อนุมัติรางวัล";
    case "DENIED":
      return "อุทธรณ์ไม่ผ่าน";
    default:
      return status;
  }
}

interface HistoryClientProps {
  initialHistory: HistoryItem[];
  initialNow?: number;
  initialError?: string | null;
}

export function HistoryClient({
  initialHistory, initialNow = 0,
  initialError = null,
}: HistoryClientProps) {
  const [now, setNow] = useState(initialNow);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);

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
      dialog.current?.close();
      setAppealTargetId(null);
      setAppealStatement("");
      setSuccess("ส่งคำร้องอุทธรณ์เรียบร้อยแล้ว");
      setFilter("all");
      await loadHistory();
    } else {
      const reason =
        typeof (res.error.details as { reason?: string } | undefined)?.reason === "string"
          ? (res.error.details as { reason: string }).reason
          : "";
      if (reason === "appeal_window_expired") {
        setFeedback("เกินระยะเวลาที่กำหนดในการยื่นอุทธรณ์แล้ว");
      } else if (reason === "appeal_already_exists") {
        setFeedback("รายการนี้มีการยื่นอุทธรณ์ไปแล้ว");
      } else {
        setFeedback("ไม่สามารถส่งคำร้องอุทธรณ์ได้ กรุณาลองใหม่อีกครั้ง");
      }
    }
  }


  const [success, setSuccess] = useState("");
  const { days, counts } = timeline(history, now, filter, query);
  const selected = Array.from(days.values()).flatMap(day => day.rows).find(row => row.item.id === selectedId);
  const item = selected?.item;

  return (
    <div className="history-view">
      {success && <p role="status">{success}</p>}
      {loading ? (
        <LoadingSkeleton
          label="กำลังโหลดประวัติการตอบ"
          variant="list"
          rows={4}
          onRetry={loadHistory}
        />
      ) : loadError ? (
        <ErrorState
          title="โหลดประวัติการตอบไม่สำเร็จ"
          description={loadError}
          onRetry={loadHistory}
          retrying={loading}
        />
      ) : !history.length ? (
        <div className="history-empty">
          <DeeDee pose="read" placement="history" />
          <h2>ยังไม่มีประวัติการตอบ</h2>
          <p>เมื่อเริ่มตอบแล้ว คุณจะติดตามสถานะและดูผลตรวจได้ที่นี่</p>
          <Link className="history-action" href="/surveys">เลือกแบบสอบถาม <Icon name="arrow" size={18} /></Link>
        </div>
      ) : (
        <>
          <div className="history-tools">
            <div role="group" aria-label="กรองตามสถานะ">
              {(Object.keys(filters) as Filter[]).map(key =>
                (key !== "other" || counts.other > 0 || filter === key) && (
                  <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                    {filters[key]} <span>{counts[key]}</span>
                  </button>
                ))}
            </div>
            <label><Icon name="search" size={19} />
              <input type="search" aria-label="ค้นหาชื่อแบบสอบถาม" placeholder="ค้นหาชื่อแบบสอบถาม"
                value={query} onChange={e => setQuery(e.target.value)} />
            </label>
          </div>
          {!days.size && (
            <EmptyState
              variant="no-results"
              mascot="search"
              title="ไม่พบประวัติที่ตรงกับตัวกรอง"
              description="ลองเปลี่ยนสถานะหรือคำค้นหา เพื่อดูประวัติการตอบแบบสอบถามทั้งหมดของคุณ"
              primaryAction={{
                label: "ล้างตัวกรอง",
                onClick: () => {
                  setFilter("all");
                  setQuery("");
                },
              }}
            />
          )}
          {Array.from(days, ([key, day]) => (
            <section className="history-day" key={key}>
              <h2>{day.heading}<time dateTime={key}>{day.date}</time></h2>
              <div className="history-list">
                {day.rows.map(({ item: row, title, category, group, label, clock }) => {
                  const art = illustration(title, category ?? "");
                  const categoryName = RESEARCH_CATEGORY_OPTIONS.find(option => option.value === category)?.label;
                  return (
                    <button className="history-row" key={row.id} aria-haspopup="dialog" onClick={() => {
                      setNow(Date.now());
                      setSelectedId(row.id);
                      setAppealTargetId(null);
                      setAppealStatement("");
                      setFeedback(null);
                      setSuccess("");
                      dialog.current?.showModal();
                    }}>
                      <time dateTime={row.submitted_at ?? row.started_at}>
                        {row.submitted_at ? <span className="sr-only">ส่ง </span> : "เริ่ม "}{clock}
                      </time>
                      <span className="history-name">
                        <span aria-hidden="true" style={art ? { backgroundImage: 'url(/dashboard/' + art + '.svg)' } : undefined}>
                          {!art && <Icon name="surveys" />}
                        </span>
                        <span><b>{title}</b><small>{categoryName ?? category}</small></span>
                      </span>
                      <span className="history-status">
                        <span data-group={group}>{label}</span>
                        {group === "appeal" && row.appeal_deadline_at &&
                          <small>ถึง {localDateTime(row.appeal_deadline_at).replace(" เวลา ", " ")}</small>}
                      </span>
                      <strong><span className="sr-only">ยอดเข้ากระเป๋าเงินเมื่อผ่าน </span>
                        {row.reward_satang_snapshot == null ? "—" : "฿" + (row.reward_satang_snapshot / 100).toFixed(2)}
                      </strong>
                      <Icon name="chevron" size={17} />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
      <dialog ref={dialog} aria-label="รายละเอียดการตอบ" className="history-detail">
        <button className="history-close" aria-label="ปิด" onClick={() => dialog.current?.close()}>×</button>
        {item && selected ? <>
          {item.status === 'PAID' && Number(item.reward_satang_snapshot) > 0 && <DeeDee pose="reward" placement="empty" />}
          {item.status === 'SUBMITTED' && <DeeDee pose="heart" placement="empty" />}
          <h2>{selected.title}</h2>
          <span data-group={selected.group}>{selected.label}</span>
          <p>เริ่มทำ {localDateTime(item.started_at)}</p>
          {item.submitted_at && <p>ส่งคำตอบ {localDateTime(item.submitted_at)}</p>}
          {item.reward_satang_snapshot != null && <p>ยอดเข้ากระเป๋าเงินเมื่อผ่าน {(item.reward_satang_snapshot / 100).toFixed(2)} บาท</p>}
          {item.quality_flags?.map((flag, i) => <p key={i}>
            เหตุผลที่ตรวจสอบ · {qualityFlagLabel(flag.reason_code)} {flag.note}
          </p>)}
          {item.appeals && item.appeals.length > 0 && (
            <div className="history-appeal-box">
              {item.appeals.map((appeal) => (
                <div key={appeal.id} className="history-appeal-item">
                  <div className="history-appeal-head">
                    <strong>คำร้องอุทธรณ์ของคุณ</strong>
                    <span className="history-appeal-badge" data-appeal-status={appeal.status}>
                      {appealStatusLabel(appeal.status)}
                    </span>
                  </div>
                  <p className="history-appeal-text">{appeal.statement}</p>
                  <small className="history-appeal-meta">
                    ยื่นเมื่อ {localDateTime(appeal.created_at)}
                  </small>
                  {appeal.decision_note && (
                    <p className="history-appeal-decision">
                      <strong>ผลการพิจารณา:</strong> {appeal.decision_note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
          {selected.group === "appeal" && item.appeal_deadline_at && <>
            <p>ยื่นอุทธรณ์ได้ถึง {localDateTime(item.appeal_deadline_at)}</p>
            {appealTargetId === item.id ? <>
              <label className="td-field">เหตุผลในการอุทธรณ์ · อย่างน้อย 10 ตัวอักษร
                <textarea rows={4} value={appealStatement} disabled={submitting}
                  onChange={e => setAppealStatement(e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-3">
                <button className="history-action" disabled={submitting} onClick={() => submitAppeal(item.id)}>
                  {submitting ? "กำลังส่ง…" : "ส่งคำร้องอุทธรณ์"}
                </button>
                <button disabled={submitting} onClick={() => { setAppealTargetId(null); setFeedback(null); }}>ยกเลิก</button>
              </div>
            </> : <button className="history-action" onClick={() => setAppealTargetId(item.id)}>ยื่นอุทธรณ์ผลการประเมิน</button>}
          </>}
          {feedback && <p role="alert">{feedback}</p>}
        </> : <p>สถานะรายการเปลี่ยนแล้ว กรุณากลับไปดูรายการล่าสุด</p>}
      </dialog>
    </div>
  );
}
