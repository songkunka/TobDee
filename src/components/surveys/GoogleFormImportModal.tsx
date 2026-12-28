'use client';

import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import { types } from '@/modules/surveys/builder';
import type { ImportedGoogleForm } from '@/modules/surveys/google-forms-import';

interface GoogleFormImportModalProps {
  open: boolean;
  hasExistingContent: boolean;
  onClose: () => void;
  onApply: (imported: ImportedGoogleForm) => void;
}

export function GoogleFormImportModal({
  open,
  hasExistingContent,
  onClose,
  onApply,
}: GoogleFormImportModalProps) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ImportedGoogleForm | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
        return;
      }
      if (e.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !modalRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !modalRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    const timer = window.setTimeout(() => {
      if (!result) {
        inputRef.current?.focus();
      } else {
        modalRef.current?.focus();
      }
    }, 40);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.clearTimeout(timer);
    };
  }, [open, loading, onClose, result]);

  if (!open) return null;

  async function handleFetch(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = url.trim();
    if (!cleaned) {
      setError('กรุณาวางลิงก์ Google Forms ก่อนกดดึงคำถาม');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    const res = await apiRequest<ImportedGoogleForm>(
      '/api/v1/my-surveys/import-google-form',
      {
        method: 'POST',
        body: JSON.stringify({ url: cleaned }),
      },
    );

    setLoading(false);
    if (!res.ok) {
      const detailMsg =
        typeof res.error.details?.message === 'string'
          ? res.error.details.message
          : null;
      setError(
        detailMsg ??
          (res.error.code === 'ERR_UNAUTHENTICATED'
            ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
            : 'ไม่สามารถดึงข้อมูลจากลิงก์นี้ได้ กรุณาตรวจสอบว่าฟอร์มเปิดเป็นสาธารณะแล้วลองใหม่'),
      );
      return;
    }

    setResult(res.data);
  }

  function handleConfirmApply() {
    if (!result) return;
    onApply(result);
    setUrl('');
    setError('');
    setResult(null);
    onClose();
  }

  function handleClose() {
    if (loading) return;
    setError('');
    onClose();
  }

  return (
    <div
      className="gf-import-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="gf-import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gf-import-title"
      >
        <div className="gf-import-head">
          <div className="gf-import-head-title">
            <span className="gf-import-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <path d="M12 18v-6" />
                <path d="m9 15 3 3 3-3" />
              </svg>
            </span>
            <div>
              <h2 id="gf-import-title">นำเข้าแบบสอบถามจาก Google Forms</h2>
              <p>วางลิงก์แบบสอบถามสาธารณะ ระบบจะแปลงโครงสร้างและคำถามให้โดยอัตโนมัติ</p>
            </div>
          </div>
          <button
            type="button"
            className="gf-import-close"
            aria-label="ปิดหน้าต่าง"
            disabled={loading}
            onClick={handleClose}
          >
            ✕
          </button>
        </div>

        <div className="gf-import-body">
          {!result ? (
            <form className="space-y-4" onSubmit={handleFetch}>
              <div className="gf-import-field">
                <label htmlFor="gf-import-url">ลิงก์ Google Form (สาธารณะ)</label>
                <input
                  ref={inputRef}
                  id="gf-import-url"
                  type="url"
                  value={url}
                  disabled={loading}
                  placeholder="https://docs.google.com/forms/d/e/.../viewform หรือ https://forms.gle/..."
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (error) setError('');
                  }}
                />
              </div>

              {error && (
                <div role="alert" className="gf-import-alert gf-import-alert-error">
                  {error}
                </div>
              )}

              <div className="gf-import-guide">
                <strong>ข้อแนะนำก่อนนำเข้า</strong>
                <ul>
                  <li>
                    คัดลอกลิงก์จากปุ่ม <strong>ส่ง / เผยแพร่</strong> ใน Google Forms (รองรับทั้ง <code>docs.google.com/forms</code> และ <code>forms.gle</code>)
                  </li>
                  <li>
                    ฟอร์มต้องเปิดเป็นสาธารณะ (ไม่บังคับลงชื่อเข้าใช้ Google และไม่จำกัดเฉพาะองค์กร)
                  </li>
                  <li>
                    รองรับคำถามข้อความ, ปรนัย, ช่องทำเครื่องหมาย, สเกลคะแนน, วันที่, แบ่งส่วน และตารางตัวเลือก (แตกเป็นข้อย่อยให้อัตโนมัติ)
                  </li>
                </ul>
              </div>

              <div className="gf-import-foot">
                <button
                  type="button"
                  className="sb-btn-outline"
                  disabled={loading}
                  onClick={handleClose}
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="sb-btn-primary"
                  disabled={loading || !url.trim()}
                >
                  {loading ? 'กำลังดึงและแปลงคำถาม…' : 'ดึงคำถามอัตโนมัติ'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="gf-import-summary">
                <div className="gf-import-summary-head">
                  <span className="gf-import-pill-ok">แปลงสำเร็จ</span>
                  <strong>{result.title}</strong>
                </div>
                {result.description && (
                  <p className="gf-import-summary-desc">{result.description}</p>
                )}
                <div className="gf-import-stats">
                  <span>{result.report.totalSections} ส่วน</span>
                  <span>·</span>
                  <span>{result.report.totalQuestions} คำถาม</span>
                  <span>·</span>
                  <span>ประมาณ {result.report.estimatedMinutes} นาที</span>
                </div>
              </div>

              {result.report.converted.length > 0 && (
                <div className="gf-import-alert gf-import-alert-info">
                  <strong>รายการที่แปลงรูปแบบอัตโนมัติ</strong>
                  <ul>
                    {result.report.converted.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              {(result.report.skipped.length > 0 || result.report.warnings.length > 0) && (
                <div className="gf-import-alert gf-import-alert-warn">
                  <strong>ข้อสังเกตจากการนำเข้า</strong>
                  <ul>
                    {result.report.skipped.map((note, idx) => (
                      <li key={`skip-${idx}`}>{note}</li>
                    ))}
                    {result.report.warnings.map((note, idx) => (
                      <li key={`warn-${idx}`}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="gf-import-preview">
                <div className="gf-import-preview-title">ตัวอย่างคำถามที่จะนำเข้า</div>
                <div className="gf-import-preview-list">
                  {result.draft.sections.map((section, sIdx) => (
                    <div key={sIdx} className="gf-import-preview-sec">
                      <div className="gf-import-preview-sec-name">
                        {section.title} ({section.questions.length} ข้อ)
                      </div>
                      <ol>
                        {section.questions.map((q, qIdx) => (
                          <li key={qIdx}>
                            <span className="gf-import-q-text">
                              {q.text}
                              {q.is_required ? ' *' : ''}
                            </span>
                            <span className="gf-import-q-type">
                              {types[q.question_type] ?? q.question_type}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>

              {hasExistingContent && (
                <p className="gf-import-replace-note">
                  การกดนำเข้าจะแทนที่คำถามร่างที่กำลังแก้ไขอยู่ในหน้านี้ (ยังไม่บันทึกลงฐานข้อมูลจนกว่าคุณจะกดบันทึก)
                </p>
              )}

              <div className="gf-import-foot">
                <button
                  type="button"
                  className="sb-btn-outline"
                  onClick={() => {
                    setResult(null);
                    setError('');
                  }}
                >
                  เปลี่ยนลิงก์
                </button>
                <button
                  type="button"
                  className="sb-btn-primary"
                  onClick={handleConfirmApply}
                >
                  นำเข้าสู่ตัวแก้ไข ({result.report.totalQuestions} ข้อ)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
