'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DeeDee } from '@/components/brand/DeeDee';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { NavLoadingDots } from '@/components/ui/NavLoadingDots';
import { ErrorState, LoadingSkeleton } from '@/components/ui/StateBlocks';
import { apiRequest } from '@/lib/api/client';
import {
  ProjectSectionHeader,
  type ProjectHeaderSummary,
} from './ProjectSectionHeader';
import {
  QUALITY_FLAG_OPTIONS,
  formatDateTimeThai,
  formatDurationThai,
  qualityFlagLabel,
  responseStatusMeta,
} from './collector-meta';
import './collector-pages.css';

export interface QuestionLookupItem {
  id: string;
  text: string;
  options: Record<string, string>;
}

export interface ProjectResponseItem {
  id: string;
  pseudonymId: string;
  status: string;
  durationSeconds: number | null;
  submittedAt: string | null;
  qualityFlags: Array<{ id: string; reasonCode: string }>;
  answers: Array<{ questionId: string; value: unknown }>;
}

const FLAGGABLE_STATUSES = new Set([
  'SUBMITTED',
  'PENDING_REVIEW',
  'UNDER_REVIEW',
]);

const REVIEW_STATUSES = new Set([
  'SUBMITTED',
  'PENDING_REVIEW',
  'UNDER_REVIEW',
  'APPEAL_OPEN',
  'FLAGGED',
]);

function formatAnswerValue(
  value: unknown,
  question?: QuestionLookupItem,
): string {
  if (value === null || value === undefined || value === '') return 'ไม่ได้ตอบ';
  const lookup = (raw: string) => question?.options[raw] ?? raw;
  if (Array.isArray(value)) {
    return value.map((item) => lookup(String(item))).join(', ') || 'ไม่ได้ตอบ';
  }
  if (typeof value === 'boolean') return value ? 'ใช่' : 'ไม่ใช่';
  if (typeof value === 'object') return JSON.stringify(value);
  const str = String(value);
  if (str === 'yes') return 'ใช่';
  if (str === 'no') return 'ไม่ใช่';
  return lookup(str);
}

interface ApiResponseRow {
  id: string;
  pseudonym_id: string;
  status: string;
  duration_seconds: number | null;
  submitted_at: string | null;
  quality_flags?: Array<{ id: string; reason_code: string }>;
  response_answers?: Array<{ question_id: string; answer_json: unknown }>;
}

export function ProjectResponsesClient({
  project,
  questions,
  responses,
  initialLoadError = null,
}: {
  project: ProjectHeaderSummary;
  questions: QuestionLookupItem[];
  responses: ProjectResponseItem[];
  initialLoadError?: string | null;
}) {
  const [items, setItems] = useState<ProjectResponseItem[]>(responses);
  const [loadError, setLoadError] = useState<string | null>(initialLoadError);
  const [reloading, setReloading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'approved' | 'review' | 'flagged'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [flagOpen, setFlagOpen] = useState(false);
  const [flagReason, setFlagReason] = useState<string>(QUALITY_FLAG_OPTIONS[0].value);
  const [flagNote, setFlagNote] = useState('');
  const [flagBusy, setFlagBusy] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagSuccess, setFlagSuccess] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    setItems(responses);
  }, [responses]);

  useEffect(() => {
    setLoadError(initialLoadError);
  }, [initialLoadError]);

  async function reloadResponses() {
    if (reloading) return;
    setReloading(true);
    setLoadError(null);
    const res = await apiRequest<{ responses: ApiResponseRow[] }>(
      `/api/v1/my-surveys/${encodeURIComponent(project.id)}/responses`,
    );
    setReloading(false);
    if (!res.ok) {
      setLoadError('ไม่สามารถโหลดรายการคำตอบได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง');
      return;
    }
    const mapped: ProjectResponseItem[] = (res.data.responses ?? []).map((row) => ({
      id: String(row.id),
      pseudonymId: String(row.pseudonym_id),
      status: String(row.status),
      durationSeconds:
        typeof row.duration_seconds === 'number' ? row.duration_seconds : null,
      submittedAt: row.submitted_at ? String(row.submitted_at) : null,
      qualityFlags: Array.isArray(row.quality_flags)
        ? row.quality_flags.map((f) => ({
            id: String(f.id),
            reasonCode: String(f.reason_code),
          }))
        : [],
      answers: Array.isArray(row.response_answers)
        ? row.response_answers.map((a) => ({
            questionId: String(a.question_id),
            value: a.answer_json,
          }))
        : [],
    }));
    setItems(mapped);
  }

  const selected = useMemo(
    () => (selectedId ? items.find((item) => item.id === selectedId) ?? null : null),
    [items, selectedId],
  );

  const questionMap = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((r) => {
      if (filter === 'approved' && !['APPROVED', 'PAID'].includes(r.status)) {
        return false;
      }
      if (filter === 'review' && !REVIEW_STATUSES.has(r.status)) {
        return false;
      }
      if (filter === 'flagged' && r.qualityFlags.length === 0) return false;
      if (!term) return true;
      return r.pseudonymId.toLowerCase().includes(term);
    });
  }, [items, filter, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selected && !dialog.open) dialog.showModal();
    if (!selected && dialog.open) dialog.close();
  }, [selected]);

  const counts = useMemo(
    () => ({
      all: items.length,
      approved: items.filter((r) => ['APPROVED', 'PAID'].includes(r.status))
        .length,
      review: items.filter((r) => REVIEW_STATUSES.has(r.status)).length,
      flagged: items.filter((r) => r.qualityFlags.length > 0).length,
    }),
    [items],
  );

  function openDetail(item: ProjectResponseItem) {
    setSelectedId(item.id);
    setFlagOpen(false);
    setFlagReason(QUALITY_FLAG_OPTIONS[0].value);
    setFlagNote('');
    setFlagError(null);
    setFlagSuccess(null);
  }

  function closeDetail() {
    setSelectedId(null);
    setFlagOpen(false);
    setFlagError(null);
    setFlagSuccess(null);
  }

  async function submitFlag(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const trimmed = flagNote.trim();
    if (trimmed.length < 5) {
      setFlagError('กรุณาระบุรายละเอียดประกอบอย่างน้อย 5 ตัวอักษร');
      return;
    }

    setFlagBusy(true);
    setFlagError(null);
    setFlagSuccess(null);

    const res = await apiRequest<{
      flag: { id: string; reasonCode: string };
      responseStatus: string;
    }>(`/api/v1/my-surveys/${project.id}/responses/${selected.id}/flag`, {
      method: 'POST',
      body: JSON.stringify({
        reason_code: flagReason,
        note: trimmed,
      }),
    });

    setFlagBusy(false);

    if (!res.ok) {
      const reason =
        typeof (res.error.details as { reason?: string } | undefined)?.reason === 'string'
          ? (res.error.details as { reason: string }).reason
          : '';
      if (reason === 'already_flagged') {
        setFlagError('คำตอบชุดนี้มีรายการแจ้งตรวจสอบที่รอพิจารณาอยู่แล้ว');
      } else if (reason === 'response_not_flaggable') {
        setFlagError('ไม่สามารถแจ้งตรวจสอบคำตอบในสถานะปัจจุบันได้');
      } else {
        setFlagError('ไม่สามารถส่งเรื่องแจ้งตรวจสอบได้ กรุณาลองใหม่อีกครั้ง');
      }
      return;
    }

    const createdFlag = res.data.flag;
    const nextStatus = res.data.responseStatus;

    setItems((prev) =>
      prev.map((row) =>
        row.id === selected.id
          ? {
              ...row,
              status: nextStatus,
              qualityFlags: [
                ...row.qualityFlags,
                { id: createdFlag.id, reasonCode: createdFlag.reasonCode },
              ],
            }
          : row,
      ),
    );
    setFlagOpen(false);
    setFlagNote('');
    setFlagSuccess('ส่งเรื่องแจ้งตรวจสอบคุณภาพให้ทีมงานกลางเรียบร้อยแล้ว');
  }

  const canFlagSelected =
    selected !== null &&
    FLAGGABLE_STATUSES.has(selected.status) &&
    selected.qualityFlags.length === 0;

  return (
    <div className="cp-view cp-responses">
      <ProjectSectionHeader
        project={project}
        active="responses"
        responseCount={items.length}
      />

      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>คำตอบที่ได้รับ (ข้อมูลนามแฝง)</h2>
            <p>
              ข้อมูลคำตอบถูกแยกออกจากข้อมูลระบุตัวตนของผู้ตอบตามมาตรฐาน PDPA สามารถตรวจสอบรายชุดและส่งออกได้
            </p>
          </div>
          <button
            type="button"
            className="cp-btn-secondary"
            disabled={reloading}
            aria-busy={reloading || undefined}
            onClick={reloadResponses}
          >
            {reloading ? (
              <>
                <NavLoadingDots variant="inline" />
                <span>กำลังโหลดใหม่...</span>
              </>
            ) : (
              <>
                <Icon name="refresh" size={15} />
                <span>โหลดใหม่</span>
              </>
            )}
          </button>
        </div>

        <div className="cp-toolbar">
          <div className="cp-filter-pills" role="group" aria-label="กรองตามสถานะคำตอบ">
            {[
              { key: 'all' as const, label: `ทั้งหมด (${counts.all})` },
              { key: 'approved' as const, label: `อนุมัติแล้ว (${counts.approved})` },
              { key: 'review' as const, label: `รอตรวจสอบ (${counts.review})` },
              { key: 'flagged' as const, label: `แจ้งเตือนคุณภาพ (${counts.flagged})` },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                className="cp-filter-pill"
                aria-pressed={filter === item.key}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="cp-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              aria-label="ค้นหาตามรหัสนามแฝง"
              placeholder="ค้นหาด้วยรหัสนามแฝง"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {reloading && items.length === 0 ? (
          <LoadingSkeleton
            variant="list"
            rows={4}
            label="กำลังโหลดรายการคำตอบ"
            slowDelayMs={5000}
            onRetry={reloadResponses}
          />
        ) : loadError ? (
          <ErrorState
            title="โหลดรายการคำตอบไม่สำเร็จ"
            description={loadError}
            retryLabel="ลองโหลดใหม่"
            onRetry={reloadResponses}
            retrying={reloading}
          />
        ) : items.length === 0 ? (
          <div className="cp-empty">
            {project.status === 'PUBLISHED' ? (
              <DeeDee pose="rest" placement="empty" />
            ) : (
              <span className="cp-empty-icon" aria-hidden="true">
                <Icon name="responses" size={26} />
              </span>
            )}
            <h3>ยังไม่มีคำตอบที่ส่งเข้ามา</h3>
            <p>
              เมื่อโครงการเผยแพร่และมีผู้เข้าร่วมตอบแบบสอบถาม รายการคำตอบแบบนามแฝงจะแสดงที่นี่ทันที
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="cp-empty">
            <DeeDee pose="search" placement="empty" />
            <h3>ไม่พบคำตอบที่ตรงกับตัวกรอง</h3>
            <p>ลองเลือกแสดงคำตอบทั้งหมดหรือล้างคำค้นหา</p>
            <button
              type="button"
              className="cp-btn-secondary"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
            >
              ล้างตัวกรอง
            </button>
          </div>
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>รหัสนามแฝง</th>
                  <th>สถานะ</th>
                  <th>เวลาที่ใช้</th>
                  <th>ส่งเมื่อ</th>
                  <th>คุณภาพข้อมูล</th>
                  <th style={{ textAlign: 'right' }}>รายละเอียด</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => {
                  const st = responseStatusMeta(r.status);
                  return (
                    <tr key={r.id}>
                      <td>
                        <code style={{ fontSize: 13, fontWeight: 600 }}>
                          {r.pseudonymId.slice(0, 14)}
                        </code>
                      </td>
                      <td>
                        <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                      </td>
                      <td>{formatDurationThai(r.durationSeconds)}</td>
                      <td>{formatDateTimeThai(r.submittedAt)}</td>
                      <td>
                        {r.qualityFlags.length > 0 ? (
                          <span className="cp-pill cp-pill-warning">
                            แจ้งเตือน {r.qualityFlags.length} ข้อ
                          </span>
                        ) : (
                          <span className="cp-hint">ผ่านเกณฑ์ปกติ</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="cp-btn-ghost"
                          onClick={() => openDetail(r)}
                        >
                          ดูคำตอบ
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Response Detail Modal */}
      <dialog
        ref={dialogRef}
        className="cp-dialog"
        aria-labelledby="resp-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          closeDetail();
        }}
      >
        {selected && (
          <div className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 id="resp-dialog-title" style={{ margin: 0, fontSize: '1.05rem' }}>
                  คำตอบจากรหัสนามแฝง {selected.pseudonymId.slice(0, 14)}
                </h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  ส่งเมื่อ {formatDateTimeThai(selected.submittedAt)} · ใช้เวลา{' '}
                  {formatDurationThai(selected.durationSeconds)}
                </p>
              </div>
              <button
                type="button"
                className="cp-btn-secondary"
                onClick={closeDetail}
              >
                ปิด
              </button>
            </div>

            <div className="cp-dialog-body">
              {flagSuccess && (
                <div className="cp-notice cp-notice-success" role="status">
                  {flagSuccess}
                </div>
              )}

              {selected.qualityFlags.length > 0 && (
                <div className="cp-notice">
                  <strong>รายการแจ้งตรวจสอบคุณภาพ:</strong>{' '}
                  {selected.qualityFlags
                    .map((f) => qualityFlagLabel(f.reasonCode))
                    .join(' · ')}
                </div>
              )}

              {selected.answers.length === 0 ? (
                <p className="cp-hint">ไม่มีรายละเอียดคำตอบในรายการนี้</p>
              ) : (
                selected.answers.map((ans, idx) => {
                  const q = questionMap.get(ans.questionId);
                  return (
                    <div key={ans.questionId + '-' + idx} className="cp-answer-item">
                      <div className="cp-answer-q">
                        {idx + 1}. {q?.text ?? 'คำถาม #' + (idx + 1)}
                      </div>
                      <div className="cp-answer-a">
                        {formatAnswerValue(ans.value, q)}
                      </div>
                    </div>
                  );
                })
              )}

              {canFlagSelected && (
                <div className="cp-flag-panel">
                  {!flagOpen ? (
                    <div className="cp-flag-trigger-row">
                      <div>
                        <strong className="cp-flag-title">พบความผิดปกติในคำตอบชุดนี้?</strong>
                        <p className="cp-hint" style={{ margin: '2px 0 0' }}>
                          ส่งให้ทีมงานกลางตรวจสอบคุณภาพก่อนระบบอนุมัติรางวัลอัตโนมัติ
                        </p>
                      </div>
                      <button
                        type="button"
                        className="cp-btn-secondary"
                        onClick={() => {
                          setFlagOpen(true);
                          setFlagError(null);
                        }}
                      >
                        แจ้งตรวจสอบคุณภาพ
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={submitFlag} className="cp-flag-form">
                      <div className="cp-flag-form-head">
                        <strong className="cp-flag-title">แจ้งตรวจสอบคุณภาพคำตอบ</strong>
                        <p className="cp-hint" style={{ margin: '2px 0 0' }}>
                          ทีมงานกลางจะเป็นผู้พิจารณาตามหลักเกณฑ์ความเป็นธรรม และเปิดสิทธิ์อุทธรณ์ให้ผู้ตอบหากไม่ผ่านเกณฑ์
                        </p>
                      </div>

                      <div className="cp-field">
                        <label htmlFor="flag-reason-select">สาเหตุที่พบความผิดปกติ</label>
                        <select
                          id="flag-reason-select"
                          value={flagReason}
                          disabled={flagBusy}
                          onChange={(e) => setFlagReason(e.target.value)}
                        >
                          {QUALITY_FLAG_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="cp-field">
                        <label htmlFor="flag-note-input">รายละเอียดประกอบการพิจารณา</label>
                        <textarea
                          id="flag-note-input"
                          rows={3}
                          value={flagNote}
                          disabled={flagBusy}
                          maxLength={500}
                          placeholder="ระบุจุดที่พบในคำตอบชุดนี้ เช่น ข้อความไม่ตรงคำถามหรือเลือกตัวเลือกเดิมซ้ำทุกข้อ"
                          onChange={(e) => setFlagNote(e.target.value)}
                        />
                        <span className="cp-hint">
                          อย่างน้อย 5 ตัวอักษร ({flagNote.trim().length}/500)
                        </span>
                      </div>

                      {flagError && (
                        <div className="cp-notice cp-notice-error" role="alert">
                          {flagError}
                        </div>
                      )}

                      <div className="cp-flag-actions">
                        <button
                          type="submit"
                          className="cp-btn-primary"
                          disabled={flagBusy || flagNote.trim().length < 5}
                        >
                          {flagBusy ? 'กำลังส่งเรื่อง…' : 'ยืนยันแจ้งตรวจสอบ'}
                        </button>
                        <button
                          type="button"
                          className="cp-btn-secondary"
                          disabled={flagBusy}
                          onClick={() => {
                            setFlagOpen(false);
                            setFlagError(null);
                          }}
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
