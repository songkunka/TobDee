'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import {
  ProjectSectionHeader,
  type ProjectHeaderSummary,
} from './ProjectSectionHeader';
import {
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

export function ProjectResponsesClient({
  project,
  questions,
  responses,
}: {
  project: ProjectHeaderSummary;
  questions: QuestionLookupItem[];
  responses: ProjectResponseItem[];
}) {
  const [filter, setFilter] = useState<'all' | 'approved' | 'review' | 'flagged'>('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ProjectResponseItem | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const questionMap = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return responses.filter((r) => {
      if (filter === 'approved' && !['APPROVED', 'PAID'].includes(r.status)) {
        return false;
      }
      if (
        filter === 'review' &&
        !['SUBMITTED', 'UNDER_REVIEW', 'FLAGGED'].includes(r.status)
      ) {
        return false;
      }
      if (filter === 'flagged' && r.qualityFlags.length === 0) return false;
      if (!term) return true;
      return r.pseudonymId.toLowerCase().includes(term);
    });
  }, [responses, filter, query]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selected && !dialog.open) dialog.showModal();
    if (!selected && dialog.open) dialog.close();
  }, [selected]);

  const counts = useMemo(
    () => ({
      all: responses.length,
      approved: responses.filter((r) => ['APPROVED', 'PAID'].includes(r.status))
        .length,
      review: responses.filter((r) =>
        ['SUBMITTED', 'UNDER_REVIEW', 'FLAGGED'].includes(r.status),
      ).length,
      flagged: responses.filter((r) => r.qualityFlags.length > 0).length,
    }),
    [responses],
  );

  return (
    <div className="cp-view cp-responses">
      <ProjectSectionHeader project={project} active="responses" />

      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>คำตอบที่ได้รับ (ข้อมูลนามแฝง)</h2>
            <p>
              ข้อมูลคำตอบถูกแยกออกจากข้อมูลระบุตัวตนของผู้ตอบตามมาตรฐาน PDPA สามารถตรวจสอบรายชุดและส่งออกได้
            </p>
          </div>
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
              placeholder="ค้นหาด้วยรหัสนามแฝง…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>

        {responses.length === 0 ? (
          <div className="cp-empty">
            {project.status === 'PUBLISHED' ? <DeeDee pose="rest" placement="empty" /> : (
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
                          onClick={() => setSelected(r)}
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
          setSelected(null);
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
                onClick={() => setSelected(null)}
              >
                ปิด
              </button>
            </div>

            <div className="cp-dialog-body">
              {selected.qualityFlags.length > 0 && (
                <div className="cp-notice">
                  <strong>รายการแจ้งเตือนคุณภาพ:</strong>{' '}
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
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
