'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { DeeDee } from '@/components/brand/DeeDee';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { useConfirmation } from '@/components/surveys/ConfirmDialog';
import { apiRequest } from '@/lib/api/client';
import type { NormalizedIdentityStatus } from '@/modules/identity/service';
import {
  answerLabel,
  choices,
  invalidAnswer,
  type Answers,
  type Attempt,
  type Question,
} from '@/modules/surveys/response-flow';
import { deterministicShuffleOptions } from '@/modules/quality/auto-check';
import { formatBaht, formatDateTimeThai } from './collector-meta';
import './collector-pages.css';
import './survey-runner.css';

export interface FullScreenSurveyMeta {
  projectId: string;
  surveyId: string;
  versionId: string;
  title: string;
  description: string | null;
  categoryLabel: string;
  institutionName: string | null;
  estimatedMinutes: number | null;
  rewardSatang: number | null;
  consentVersion: string;
  consentContent: string;
  startsAt: string | null;
  endsAt: string | null;
  profileComplete: boolean;
  kycStatus?: NormalizedIdentityStatus;
  kycGateEnforced?: boolean;
}

const TERMINAL_MESSAGES: Record<
  string,
  { title: string; body: string }
> = {
  withdrawn: {
    title: 'ถอนความยินยอมเรียบร้อยแล้ว',
    body: 'ระบบได้ลบร่างคำตอบและคืนสิทธิ์โควตาเรียบร้อยแล้ว คุณไม่สามารถเริ่มทำแบบสอบถามชุดนี้ซ้ำได้อีก',
  },
  expired: {
    title: 'หมดเวลาการจองสิทธิ์ตอบแบบสอบถาม',
    body: 'เวลาการจองโควตาสำหรับร่างคำตอบนี้สิ้นสุดลงแล้ว ระบบได้คืนสิทธิ์ให้ผู้ตอบท่านอื่นเรียบร้อยแล้ว',
  },
  full: {
    title: 'โควตาผู้ตอบเต็มแล้ว',
    body: 'แบบสอบถามนี้ได้รับคำตอบครบตามจำนวนเป้าหมายแล้ว ลองเลือกแบบสอบถามอื่นที่ยังเปิดรับอยู่',
  },
  closed: {
    title: 'แบบสอบถามปิดรับคำตอบแล้ว',
    body: 'แบบสอบถามนี้อยู่นอกช่วงเวลาที่เปิดรับหรือถูกปิดรับคำตอบแล้ว',
  },
  ineligible: {
    title: 'คุณสมบัติยังไม่ตรงกับกลุ่มเป้าหมายของแบบสอบถามนี้',
    body: 'ผู้เก็บข้อมูลกำหนดเกณฑ์กลุ่มเป้าหมายเฉพาะสำหรับโครงการนี้ คุณสามารถเลือกทำแบบสอบถามอื่นที่ตรงกับข้อมูลของคุณได้ทันที',
  },
  blocked: {
    title: 'ไม่สามารถเข้าตอบแบบสอบถามชุดนี้ได้',
    body: 'คุณอาจเคยส่งคำตอบในโครงการนี้แล้ว หรือโครงการหยุดรับคำตอบชั่วคราว',
  },
  stale: {
    title: 'ข้อมูลแบบสอบถามมีการอัปเดต',
    body: 'กรุณาโหลดหน้านี้อีกครั้งเพื่อรับรายละเอียดเวอร์ชันล่าสุดก่อนดำเนินการต่อ',
  },
  unsupported: {
    title: 'ยังไม่รองรับรูปแบบคำถามของโครงการนี้',
    body: 'กรุณากลับไปเลือกแบบสอบถามอื่นที่เปิดรับอยู่',
  },
  error: {
    title: 'ไม่สามารถเชื่อมต่อระบบได้ชั่วคราว',
    body: 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
  },
};

function isAnswered(q: Question, val: Answers[string] | undefined): boolean {
  if (!val) return false;
  if (Array.isArray(val)) return val.length > 0;
  return val.trim().length > 0;
}

function formatRemainingMinutes(expiresIso: string, nowMs: number): {
  label: string;
  urgent: boolean;
} {
  const diffMs = Date.parse(expiresIso) - nowMs;
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return { label: 'หมดเวลาแล้ว', urgent: true };
  }
  const mins = Math.ceil(diffMs / 60000);
  return {
    label: `เหลือเวลา ${mins} นาที`,
    urgent: mins <= 5,
  };
}

function RunnerQuestionInput({
  q,
  shuffleSeed,
  value,
  onChange,
}: {
  q: Question;
  shuffleSeed: string;
  value: Answers[string] | undefined;
  onChange: (next: string | string[]) => void;
}) {
  const baseOpts = choices(q);
  const opts = useMemo(
    () =>
      q.randomize_options && baseOpts.length > 1
        ? deterministicShuffleOptions(baseOpts, shuffleSeed)
        : baseOpts,
    [baseOpts, q.randomize_options, shuffleSeed],
  );
  const multi = q.question_type === 'multiple_choice';
  const selectedArray = Array.isArray(value) ? value : [];
  const strValue = typeof value === 'string' ? value : '';

  if (opts.length > 0) {
    return (
      <div className="sr-choices">
        {opts.map((opt) => {
          const isSelected = multi
            ? selectedArray.includes(opt.id)
            : strValue === opt.id;
          return (
            <label
              key={opt.id}
              className="sr-choice-card"
              data-selected={isSelected ? 'true' : 'false'}
            >
              <input
                type={multi ? 'checkbox' : 'radio'}
                name={`q-${q.id}`}
                checked={isSelected}
                onChange={(e) => {
                  if (!multi) {
                    onChange(opt.id);
                  } else {
                    onChange(
                      e.target.checked
                        ? [...selectedArray, opt.id]
                        : selectedArray.filter((id) => id !== opt.id),
                    );
                  }
                }}
              />
              <span>{opt.label}</span>
            </label>
          );
        })}
        {!q.is_required && !multi && strValue && (
          <div>
            <button
              type="button"
              className="cp-btn-ghost"
              onClick={() => onChange('')}
            >
              ล้างคำตอบข้อนี้
            </button>
          </div>
        )}
      </div>
    );
  }

  if (q.question_type === 'rating') {
    return (
      <div className="space-y-2">
        <div className="sr-rating-row" role="group" aria-label={q.text}>
          {['1', '2', '3', '4', '5'].map((score) => (
            <button
              key={score}
              type="button"
              className="sr-rating-btn"
              aria-pressed={strValue === score}
              onClick={() => onChange(score)}
            >
              {score}
            </button>
          ))}
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12.5,
            color: 'var(--td-muted)',
          }}
        >
          <span>น้อยที่สุด (1)</span>
          <span>มากที่สุด (5)</span>
        </div>
      </div>
    );
  }

  if (q.question_type === 'long_text') {
    return (
      <textarea
        className="sr-textarea"
        aria-label={q.text}
        maxLength={5000}
        placeholder="พิมพ์คำตอบของคุณที่นี่"
        value={strValue}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  return (
    <input
      className="sr-text-input"
      aria-label={q.text}
      maxLength={5000}
      type={
        q.question_type === 'date'
          ? 'date'
          : q.question_type === 'number'
            ? 'number'
            : 'text'
      }
      step={q.question_type === 'number' ? 'any' : undefined}
      placeholder={q.question_type === 'number' ? 'กรอกตัวเลข' : 'พิมพ์คำตอบของคุณ'}
      value={strValue}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function FullScreenSurveyClient({
  meta,
  initialAttempt,
  initialNow,
}: {
  meta: FullScreenSurveyMeta;
  initialAttempt: Attempt;
  initialNow: number;
}) {
  const [attempt, setAttempt] = useState<Attempt>(
    initialAttempt.state === 'ready' && initialAttempt.version !== meta.versionId
      ? { state: 'stale' }
      : initialAttempt,
  );
  const [answers, setAnswers] = useState<Answers>(
    initialAttempt.state === 'draft' ? initialAttempt.answers : {},
  );
  const [accepted, setAccepted] = useState(false);
  const [viewMode, setViewMode] = useState<'focus' | 'all'>('focus');
  const [stepIndex, setStepIndex] = useState(0);
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(
    null,
  );
  const [nowMs, setNowMs] = useState(initialNow);
  const [kycStatus, setKycStatus] = useState<NormalizedIdentityStatus>(
    meta.kycStatus ?? 'unverified',
  );
  const { ask, dialog } = useConfirmation();

  useEffect(() => {
    if (attempt.state !== 'draft') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [attempt.state]);

  const questions = useMemo(
    () => (attempt.state === 'draft' ? attempt.snapshot.questions : []),
    [attempt],
  );
  const safeIndex = Math.min(stepIndex, Math.max(0, questions.length - 1));
  const currentQuestion = questions[safeIndex];

  const answeredCount = useMemo(
    () => questions.filter((q) => isAnswered(q, answers[q.id])).length,
    [questions, answers],
  );

  const progressPercent = useMemo(() => {
    if (attempt.state === 'submitted') return 100;
    if (attempt.state !== 'draft' || questions.length === 0) return 0;
    if (review) return 100;
    return Math.round((answeredCount / questions.length) * 100);
  }, [attempt.state, questions.length, review, answeredCount]);

  async function send(action: 'read' | 'start' | 'save' | 'submit' | 'withdraw') {
    if (busy) return;
    setBusy(true);
    setNotice(null);

    const body =
      action === 'start'
        ? {
            action,
            version: meta.versionId,
            consentVersion: meta.consentVersion,
            accepted,
          }
        : attempt.state === 'draft' && action !== 'read'
          ? {
              action,
              version: attempt.snapshot.version,
              revision: attempt.revision,
              ...(action !== 'withdraw' && { answers }),
            }
          : { action: 'read' };

    const result = await apiRequest<Attempt>(
      `/api/v1/surveys/${meta.surveyId}/start`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );

    setBusy(false);

    if (!result.ok) {
      if (
        result.error.code === 'ERR_FORBIDDEN' &&
        result.error.details?.reason === 'kyc_verification_required'
      ) {
        const serverStatus = result.error.details.kycStatus;
        if (
          serverStatus === 'unverified' ||
          serverStatus === 'pending' ||
          serverStatus === 'manual_review' ||
          serverStatus === 'verified' ||
          serverStatus === 'rejected' ||
          serverStatus === 'expired'
        ) {
          setKycStatus(serverStatus);
        }
        setAttempt({ state: 'identity' });
        return;
      }

      setNotice({
        tone: 'error',
        text:
          result.error.code === 'ERR_VALIDATION_FAILED'
            ? 'รูปแบบคำตอบบางข้อไม่ถูกต้อง กรุณาตรวจสอบคำตอบอีกครั้ง'
            : 'ไม่สามารถเชื่อมต่อระบบได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
      });
      return;
    }

    const next = result.data;
    if (next.state === 'stale' && attempt.state === 'draft') {
      setNotice({
        tone: 'error',
        text: 'พบการแก้ไขร่างคำตอบจากอีกหน้าต่างหนึ่ง กรุณารีเฟรชเพื่อดูข้อมูลล่าสุด',
      });
      return;
    }

    setAttempt(
      next.state === 'ready' && next.version !== meta.versionId
        ? { state: 'stale' }
        : next,
    );
    if (next.state === 'draft') {
      setAnswers(next.answers);
    }
    if (action === 'start') {
      setStepIndex(0);
      setReview(false);
    } else if (action === 'save' && next.state === 'draft') {
      setNotice({
        tone: 'success',
        text: 'บันทึกร่างเรียบร้อยแล้ว คุณสามารถกลับมาทำต่อก่อนหมดเวลาได้',
      });
    } else if (action !== 'save') {
      setReview(false);
    }
  }

  function enterReview() {
    const firstInvalidIdx = questions.findIndex((q) =>
      invalidAnswer(q, answers[q.id]),
    );
    if (firstInvalidIdx >= 0) {
      setStepIndex(firstInvalidIdx);
      setReview(false);
      setNotice({
        tone: 'error',
        text: `กรุณาตอบคำถามข้อที่ ${firstInvalidIdx + 1} ให้ครบถ้วนก่อนดำเนินการต่อ`,
      });
      return;
    }
    setNotice(null);
    setReview(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNextStep() {
    if (!currentQuestion) return;
    if (invalidAnswer(currentQuestion, answers[currentQuestion.id])) {
      setNotice({
        tone: 'error',
        text: 'กรุณาตอบคำถามข้อนี้ให้ครบถ้วนก่อนไปยังข้อถัดไป',
      });
      return;
    }
    setNotice(null);
    if (safeIndex < questions.length - 1) {
      setStepIndex(safeIndex + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      enterReview();
    }
  }

  const timerInfo =
    attempt.state === 'draft'
      ? formatRemainingMinutes(attempt.expires, nowMs)
      : null;

  return (
    <div className="sr-shell">
      {/* Minimal Distraction-Free Focus Top Bar */}
      <header className="sr-topbar">
        <div className="sr-topbar-inner">
          <div className="sr-topbar-left">
            <Link href="/surveys" className="sr-exit-btn">
              ← ออกจากแบบสอบถาม
            </Link>
            <BrandLogo variant="symbol" className="h-7 w-7 shrink-0 object-contain" />
            <p className="sr-topbar-title">{meta.title}</p>
          </div>

          <div className="sr-topbar-right">
            {attempt.state === 'draft' && !review && questions.length > 1 && (
              <div className="sr-mode-toggle" role="group" aria-label="รูปแบบการแสดงคำถาม">
                <button
                  type="button"
                  aria-pressed={viewMode === 'focus'}
                  onClick={() => setViewMode('focus')}
                >
                  ทีละข้อ
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'all'}
                  onClick={() => setViewMode('all')}
                >
                  ดูทั้งหมด
                </button>
              </div>
            )}

            {timerInfo && (
              <span className="sr-timer-pill" data-urgent={timerInfo.urgent ? 'true' : 'false'}>
                {timerInfo.label}
              </span>
            )}
          </div>
        </div>
        <div className="sr-progress-track" aria-hidden="true">
          <div
            className="sr-progress-fill"
            style={{
              transform: `scaleX(${Math.min(1, Math.max(0, progressPercent / 100))})`,
            }}
          />
        </div>
      </header>

      <main className="sr-main">
        {notice && (
          <div
            className={`cp-notice ${
              notice.tone === 'success'
                ? 'cp-notice-success'
                : notice.tone === 'error'
                  ? 'cp-notice-error'
                  : ''
            }`}
            style={{ marginBottom: 16 }}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          >
            {notice.text}
          </div>
        )}

        {/* Stage 1: Briefing & Informed Consent */}
        {attempt.state === 'ready' && (
          <section className="sr-card">
            <div style={{ display: 'grid', gap: 10 }}>
              <div>
                <span className="cp-pill cp-pill-info">{meta.categoryLabel}</span>
              </div>
              <h1 className="sr-brief-title">{meta.title}</h1>
              {meta.institutionName && (
                <p className="cp-hint" style={{ margin: 0 }}>
                  ผู้เก็บข้อมูล: {meta.institutionName}
                </p>
              )}
              {meta.description && (
                <p className="sr-brief-desc">{meta.description}</p>
              )}
            </div>

            <div className="sr-meta-strip">
              <div className="sr-meta-cell">
                <small>ยอดรางวัลเมื่อผ่านการตรวจ</small>
                <strong>
                  {meta.rewardSatang !== null ? formatBaht(meta.rewardSatang) : '–'}
                </strong>
              </div>
              <div className="sr-meta-cell">
                <small>เวลาที่ใช้โดยประมาณ</small>
                <strong>
                  {meta.estimatedMinutes !== null
                    ? `${meta.estimatedMinutes} นาที`
                    : 'ไม่ระบุ'}
                </strong>
              </div>
              <div className="sr-meta-cell">
                <small>สิทธิ์การตอบ</small>
                <strong>1 ครั้งต่อบัญชี</strong>
              </div>
            </div>

            {(meta.startsAt || meta.endsAt) && (
              <p className="cp-hint" style={{ margin: 0 }}>
                {meta.startsAt ? `เปิดรับ ${formatDateTimeThai(meta.startsAt)}` : ''}
                {meta.startsAt && meta.endsAt ? ' · ' : ''}
                {meta.endsAt ? `ปิดรับ ${formatDateTimeThai(meta.endsAt)}` : ''}
              </p>
            )}

            <div style={{ display: 'grid', gap: 8 }}>
              <strong style={{ fontSize: 14.5 }}>
                เอกสารชี้แจงและขอความยินยอม (ฉบับ {meta.consentVersion})
              </strong>
              <div className="sr-consent-box">
                {meta.consentContent.trim() ||
                  'ไม่พบรายละเอียดความยินยอมสำหรับโครงการนี้'}
              </div>
              <p className="cp-hint" style={{ margin: 0 }}>
                เมื่อเริ่มตอบ ระบบจะจองโควตาให้คุณชั่วคราว คำตอบของคุณจะส่งต่อให้ผู้เก็บข้อมูลในรูปแบบรหัสนามแฝงเท่านั้น กรุณาอย่ากรอกข้อมูลส่วนตัวที่ระบุตัวตนในช่องคำตอบ
              </p>
            </div>

            <label className="sr-consent-check">
              <input
                type="checkbox"
                checked={accepted}
                disabled={busy}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                ฉันได้อ่านทำความเข้าใจเงื่อนไขฉบับ {meta.consentVersion} และยินยอมเข้าร่วมตอบแบบสอบถามนี้ด้วยความสมัครใจ
              </span>
            </label>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <button
                type="button"
                className="cp-btn-primary"
                disabled={busy || !accepted || !meta.consentContent.trim()}
                onClick={() => void send('start')}
              >
                {busy ? 'กำลังเตรียมแบบสอบถาม…' : 'เริ่มตอบแบบสอบถาม'}
              </button>
              <Link href="/surveys" className="cp-btn-secondary">
                กลับไปหน้าแบบสอบถาม
              </Link>
            </div>
          </section>
        )}

        {/* Stage 2: Active Answering */}
        {attempt.state === 'draft' && !review && (
          <section className="sr-card">
            <div className="sr-q-meta">
              <span>
                ความคืบหน้า: ตอบแล้ว <strong>{answeredCount}</strong> จาก{' '}
                <strong>{questions.length}</strong> ข้อ
              </span>
              <button
                type="button"
                className="sr-withdraw-link"
                disabled={busy}
                onClick={() =>
                  ask({
                    title: 'ถอนความยินยอมและลบร่างคำตอบ?',
                    description:
                      'ระบบจะลบร่างคำตอบนี้อย่างถาวรและคืนสิทธิ์โควตา คุณจะไม่สามารถกลับมาเริ่มตอบแบบสอบถามชุดนี้ได้อีก',
                    action: 'ยืนยันถอนความยินยอม',
                    onConfirm: () => void send('withdraw'),
                  })
                }
              >
                ถอนความยินยอม
              </button>
            </div>

            {viewMode === 'focus' && questions.length > 1 && (
              <div className="sr-dots" aria-label="เลือกไปยังข้อคำถาม">
                {questions.map((q, idx) => (
                  <button
                    key={q.id}
                    type="button"
                    className="sr-dot"
                    aria-current={idx === safeIndex ? 'step' : undefined}
                    data-answered={isAnswered(q, answers[q.id]) ? 'true' : 'false'}
                    onClick={() => {
                      setNotice(null);
                      setStepIndex(idx);
                    }}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            {viewMode === 'focus' && currentQuestion ? (
              <div className="sr-q-block">
                <div className="sr-q-meta">
                  <span>
                    ข้อที่ {safeIndex + 1} จาก {questions.length}
                  </span>
                  <span
                    className={`cp-pill ${
                      currentQuestion.is_required ? 'cp-pill-info' : 'cp-pill-neutral'
                    }`}
                  >
                    {currentQuestion.is_required ? 'จำเป็นต้องตอบ' : 'ข้ามได้'}
                  </span>
                </div>
                <h1 className="sr-q-title">{currentQuestion.text}</h1>
                {currentQuestion.description && (
                  <p className="sr-q-desc">{currentQuestion.description}</p>
                )}
                <RunnerQuestionInput
                  q={currentQuestion}
                  shuffleSeed={`${attempt.snapshot.responseId ?? meta.surveyId}:${currentQuestion.id}`}
                  value={answers[currentQuestion.id]}
                  onChange={(val) => {
                    setNotice(null);
                    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: val }));
                  }}
                />
              </div>
            ) : (
              <div>
                {questions.map((q, idx) => (
                  <div key={q.id} className="sr-q-block">
                    <div className="sr-q-meta">
                      <span>ข้อที่ {idx + 1}</span>
                      <span
                        className={`cp-pill ${
                          q.is_required ? 'cp-pill-info' : 'cp-pill-neutral'
                        }`}
                      >
                        {q.is_required ? 'จำเป็นต้องตอบ' : 'ข้ามได้'}
                      </span>
                    </div>
                    <h2 className="sr-q-title">{q.text}</h2>
                    {q.description && <p className="sr-q-desc">{q.description}</p>}
                    <RunnerQuestionInput
                      q={q}
                      shuffleSeed={`${attempt.snapshot.responseId ?? meta.surveyId}:${q.id}`}
                      value={answers[q.id]}
                      onChange={(val) => {
                        setNotice(null);
                        setAnswers((prev) => ({ ...prev, [q.id]: val }));
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Stage 3: Pre-Submit Review */}
        {attempt.state === 'draft' && review && (
          <section className="sr-card">
            <div>
              <h1 className="sr-brief-title" style={{ fontSize: '1.35rem' }}>
                ตรวจสอบคำตอบก่อนส่ง
              </h1>
              <p className="cp-hint" style={{ margin: '4px 0 0' }}>
                กรุณาตรวจสอบคำตอบทั้งหมดก่อนกดยืนยัน เมื่อส่งแล้วจะไม่สามารถแก้ไขคำตอบได้
              </p>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              {questions.map((q, idx) => (
                <div key={q.id} className="sr-review-item">
                  <div style={{ minWidth: 0 }}>
                    <div className="sr-review-q">
                      {idx + 1}. {q.text}
                    </div>
                    <div className="sr-review-a">{answerLabel(q, answers[q.id])}</div>
                  </div>
                  <button
                    type="button"
                    className="cp-btn-ghost"
                    disabled={busy}
                    onClick={() => {
                      setStepIndex(idx);
                      setViewMode('focus');
                      setReview(false);
                    }}
                  >
                    แก้ไข
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Stage 4: Submitted */}
        {attempt.state === 'submitted' && (
          <section className="sr-card sr-status-card">
            <DeeDee pose="success" placement="submitted" />
            <h1>ส่งคำตอบเรียบร้อยแล้ว</h1>
            <p>
              ขอบคุณที่สละเวลาตอบแบบสอบถาม &ldquo;{meta.title}&rdquo;{' '}
              {meta.rewardSatang !== null && meta.rewardSatang > 0
                ? `ยอดรางวัล ${formatBaht(meta.rewardSatang)} จะเข้ากระเป๋าเงินของคุณทันทีเมื่อผ่านการตรวจสอบคุณภาพ`
                : 'คุณสามารถติดตามสถานะคำตอบได้ที่หน้าประวัติการตอบ'}
            </p>
            <div className="sr-status-actions">
              <Link href="/history" className="cp-btn-primary">
                ดูประวัติการตอบ
              </Link>
              <Link href="/surveys" className="cp-btn-secondary">
                เลือกแบบสอบถามอื่น
              </Link>
            </div>
          </section>
        )}

        {/* Stage 5: Identity or Age Gate */}
        {(attempt.state === 'identity' || attempt.state === 'age') && (
          <section className="sr-card sr-status-card">
            {attempt.state === 'identity' && (
              <span
                aria-hidden="true"
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: 56,
                  height: 56,
                  borderRadius: 16,
                  background: 'var(--td-tint)',
                  border: '1px solid var(--td-tint-line)',
                  color: 'var(--td-emerald-ink)',
                }}
              >
                <Icon name="privacy" size={26} />
              </span>
            )}
            <h1>
              {attempt.state === 'age'
                ? 'ยังไม่ผ่านเกณฑ์อายุ 20 ปีขึ้นไป'
                : kycStatus === 'pending' || kycStatus === 'manual_review'
                  ? 'การยืนยันตัวตนอยู่ระหว่างการตรวจสอบ'
                  : kycStatus === 'rejected' || kycStatus === 'expired'
                    ? 'กรุณายืนยันตัวตนอีกครั้งก่อนเริ่มทำแบบสอบถาม'
                    : 'กรุณายืนยันตัวตนก่อนเริ่มทำแบบสอบถาม'}
            </h1>
            <p>
              {attempt.state === 'age'
                ? 'แพลตฟอร์มตอบดีเปิดให้บริการเฉพาะผู้ที่มีอายุ 20 ปีขึ้นไป (บรรลุนิติภาวะ) กรุณาตรวจสอบวันเดือนปีเกิดในข้อมูลจับคู่แบบสอบถามของคุณ'
                : kycStatus === 'pending' || kycStatus === 'manual_review'
                  ? 'ระบบกำลังตรวจสอบผลการยืนยันตัวตนของคุณ สามารถเปิดหน้ายืนยันตัวตนเพื่ออัปเดตสถานะล่าสุด แล้วกลับมาทำแบบสอบถามนี้ได้ทันทีเมื่อยืนยันสำเร็จ'
                  : kycStatus === 'rejected' || kycStatus === 'expired'
                    ? 'รายการยืนยันตัวตนก่อนหน้ายังไม่สมบูรณ์หรือหมดอายุ เพื่อป้องกันบัญชีซ้ำและคุ้มครองสิทธิ์การถอนเงินรางวัล กรุณายืนยันตัวตนด้วยบัตรประชาชนให้เรียบร้อยก่อนเริ่มตอบ'
                    : 'เพื่อป้องกันบัญชีซ้ำ ตรวจสอบเกณฑ์อายุ 20 ปีขึ้นไป และคุ้มครองสิทธิ์การถอนเงินรางวัล กรุณายืนยันตัวตนด้วยบัตรประชาชนให้เรียบร้อยก่อนเริ่มตอบ (ไม่จัดเก็บภาพหรือเลขบัตร 13 หลัก)'}
            </p>
            <div className="sr-status-actions">
              {attempt.state === 'identity' ? (
                <Link
                  href={`/kyc?from=${encodeURIComponent(`/surveys/${meta.projectId}`)}`}
                  className="cp-btn-primary"
                >
                  {kycStatus === 'pending' || kycStatus === 'manual_review'
                    ? 'ตรวจสอบสถานะการยืนยันตัวตน'
                    : 'ไปหน้ายืนยันตัวตน'}
                </Link>
              ) : (
                <Link href="/onboarding" className="cp-btn-primary">
                  ตรวจสอบข้อมูลวันเกิด
                </Link>
              )}
              <Link href="/surveys" className="cp-btn-secondary">
                กลับไปหน้าแบบสอบถาม
              </Link>
            </div>
          </section>
        )}

        {/* Stage 6: Other Terminal / Unavailable States */}
        {!['ready', 'draft', 'submitted', 'identity', 'age'].includes(
          attempt.state,
        ) && (
          <section className="sr-card sr-status-card">
            <h1>{TERMINAL_MESSAGES[attempt.state]?.title ?? 'ไม่สามารถดำเนินการได้'}</h1>
            <p>
              {TERMINAL_MESSAGES[attempt.state]?.body ??
                'กรุณากลับไปเลือกแบบสอบถามอื่นที่เปิดรับอยู่'}
            </p>
            <div className="sr-status-actions">
              {attempt.state === 'stale' && (
                <button
                  type="button"
                  className="cp-btn-primary"
                  onClick={() => window.location.reload()}
                >
                  โหลดหน้าใหม่
                </button>
              )}
              <Link href="/surveys" className="cp-btn-secondary">
                กลับไปหน้าแบบสอบถาม
              </Link>
            </div>
          </section>
        )}
      </main>

      {/* Sticky Bottom Action Bar during Active Answering / Review */}
      {attempt.state === 'draft' && (
        <div className="sr-bottombar">
          <div className="sr-bottombar-inner">
            {review ? (
              <>
                <button
                  type="button"
                  className="cp-btn-secondary"
                  disabled={busy}
                  onClick={() => setReview(false)}
                >
                  ← กลับไปแก้ไข
                </button>
                <button
                  type="button"
                  className="cp-btn-primary"
                  disabled={busy}
                  onClick={() => void send('submit')}
                >
                  {busy ? 'กำลังส่งคำตอบ…' : 'ยืนยันส่งคำตอบ'}
                </button>
              </>
            ) : (
              <>
                <div className="sr-bottombar-group">
                  {viewMode === 'focus' && safeIndex > 0 && (
                    <button
                      type="button"
                      className="cp-btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        setNotice(null);
                        setStepIndex(safeIndex - 1);
                      }}
                    >
                      ← ข้อก่อนหน้า
                    </button>
                  )}
                  <button
                    type="button"
                    className="cp-btn-secondary"
                    disabled={busy}
                    onClick={() => void send('save')}
                  >
                    {busy ? 'กำลังบันทึก…' : 'บันทึกร่าง'}
                  </button>
                </div>

                <button
                  type="button"
                  className="cp-btn-primary"
                  disabled={busy}
                  onClick={() => {
                    if (viewMode === 'focus') {
                      handleNextStep();
                    } else {
                      enterReview();
                    }
                  }}
                >
                  {viewMode === 'focus' && safeIndex < questions.length - 1
                    ? 'ข้อถัดไป →'
                    : 'ตรวจคำตอบก่อนส่ง'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {dialog}
    </div>
  );
}
