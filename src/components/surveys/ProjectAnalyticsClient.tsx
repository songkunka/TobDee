'use client';

import Link from 'next/link';
import React, { useMemo, useState } from 'react';
import { DeeDee } from '@/components/brand/DeeDee';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { InfoTip } from '@/components/ui/InfoTip';
import {
  aggregateDemographicSummary,
  aggregateQuestionAnalytics,
  buildDemographicCrossTab,
  DEMOGRAPHIC_DIMENSION_LABELS,
  DEMOGRAPHIC_DIMENSIONS,
  isCrossTabSupportedQuestionType,
  SMALL_CELL_THRESHOLD,
  type AnalyticsQuestionInput,
  type AnalyticsResponseInput,
  type DemographicDimension,
  type DemographicDimensionSummary,
  type QuestionAnalyticsResult,
} from '@/modules/surveys/analytics';
import { types as questionTypeLabels } from '@/modules/surveys/builder';
import {
  AUTOMATED_QUALITY_CRITERIA_COPY,
  categoryLabel,
  formatDurationThai,
  qualityFlagLabel,
} from './collector-meta';
import {
  ProjectSectionHeader,
  type ProjectHeaderSummary,
} from './ProjectSectionHeader';
import './collector-pages.css';
import './project-analytics.css';

export interface ProjectAnalyticsResponseItem extends AnalyticsResponseInput {
  flags: string[];
}

type ScopeFilter = 'all' | 'approved';
type TypeFilter = 'all' | 'choice' | 'rating' | 'number' | 'text';

const ETHICS_SUPPRESSION_TIP_TEXT =
  'ตามมาตรฐานจริยธรรมการวิจัย (/ethics) และกฎหมาย PDPA เซลล์หรือกลุ่มประชากรที่มีผู้ตอบน้อยกว่า 5 ราย (n < 5) จะถูกระงับการแสดงตัวเลข พร้อมระงับเซลล์เสริมในแถวหรือคอลัมน์เดียวกันหากมีเซลล์ถูกระงับเพียง 1 ช่อง เพื่อป้องกันการคำนวณย้อนกลับและระบุตัวตนผู้ตอบทางอ้อม';

function computeMedian(sorted: readonly number[]): number {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function matchesTypeFilter(qType: string, filter: TypeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'choice') {
    return (
      qType === 'single_choice' ||
      qType === 'multiple_choice' ||
      qType === 'yes_no'
    );
  }
  if (filter === 'rating') return qType === 'rating';
  if (filter === 'number') return qType === 'number';
  return qType === 'short_text' || qType === 'long_text' || qType === 'date';
}

function formatNumberThai(value: number): string {
  return value.toLocaleString('th-TH', { maximumFractionDigits: 2 });
}

function PrintIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z" />
    </svg>
  );
}

function ShieldIcon({ size = 16 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM9 12l2 2 4-5" />
    </svg>
  );
}

function DemographicDimensionCard({
  summary,
}: {
  summary: DemographicDimensionSummary;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleBuckets = expanded
    ? summary.buckets
    : summary.buckets.slice(0, 5);
  const hiddenCount = Math.max(0, summary.buckets.length - visibleBuckets.length);

  return (
    <div className="pa-demo-card">
      <div className="pa-demo-card-head">
        <h3>{summary.label}</h3>
        {summary.ethicsProtectionApplied ? (
          <span className="pa-ethics-pill" title="ระงับกลุ่มย่อยที่มีผู้ตอบน้อยกว่า 5 ราย">
            <ShieldIcon size={13} />
            <span>คุ้มครอง n &lt; {summary.threshold}</span>
          </span>
        ) : (
          <span className="pa-demo-count">
            {summary.buckets.length} กลุ่ม
          </span>
        )}
      </div>

      {summary.buckets.length === 0 ? (
        <p className="pa-demo-empty">ยังไม่มีข้อมูลประชากร</p>
      ) : (
        <div className="pa-demo-list">
          {visibleBuckets.map((bucket) => (
            <div key={bucket.key} className="pa-demo-row">
              <div className="pa-demo-row-top">
                <span className="pa-demo-label">{bucket.label}</span>
                {bucket.suppressed ? (
                  <span className="pa-suppressed-inline">
                    <span
                      className="pa-suppressed-badge"
                      data-reason={bucket.suppressionReason ?? 'primary'}
                    >
                      {bucket.displayCount}
                    </span>
                    <InfoTip
                      label={`เหตุผลการคุ้มครองกลุ่ม ${bucket.label}`}
                      title="มาตรการปกป้องข้อมูลกลุ่มย่อย (n < 5)"
                      text={
                        bucket.suppressionReason === 'complementary'
                          ? 'ระงับการแสดงตัวเลขเพิ่มเติม (Complementary Suppression) เพื่อป้องกันการลบจากยอดรวมเพื่อคำนวณค่าของกลุ่มที่มีผู้ตอบน้อยกว่า 5 ราย ตามนโยบาย /ethics และ PDPA'
                          : ETHICS_SUPPRESSION_TIP_TEXT
                      }
                      align="end"
                    />
                  </span>
                ) : (
                  <span className="pa-demo-stat">
                    <strong>{bucket.displayCount}</strong> ({bucket.displayPercent})
                  </span>
                )}
              </div>
              <div className="pa-demo-track" role="presentation">
                {bucket.suppressed ? (
                  <div className="pa-demo-fill-masked" />
                ) : (
                  <div
                    className="pa-demo-fill"
                    style={{
                      transform: `scaleX(${Math.min(1, Math.max(0, (bucket.percent ?? 0) / 100))})`,
                    }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {hiddenCount > 0 && (
        <button
          type="button"
          className="pa-demo-toggle pa-print-hide"
          onClick={() => setExpanded(true)}
        >
          ดูเพิ่มเติมอีก {hiddenCount} กลุ่ม
        </button>
      )}
      {expanded && summary.buckets.length > 5 && (
        <button
          type="button"
          className="pa-demo-toggle pa-print-hide"
          onClick={() => setExpanded(false)}
        >
          ย่อรายการ
        </button>
      )}
    </div>
  );
}

function DemographicOverviewStrip({
  responses,
}: {
  responses: readonly ProjectAnalyticsResponseItem[];
}) {
  const summaries = useMemo(
    () => aggregateDemographicSummary(responses, SMALL_CELL_THRESHOLD),
    [responses],
  );

  const totalSuppressedBuckets = useMemo(
    () => summaries.reduce((sum, s) => sum + s.suppressedBucketCount, 0),
    [summaries],
  );

  return (
    <section
      className="pa-demo-section"
      aria-labelledby="pa-demo-overview-heading"
    >
      <div className="pa-section-card-head">
        <div>
          <h2 id="pa-demo-overview-heading" className="pa-card-title">
            ภาพรวมข้อมูลประชากรศาสตร์ของผู้ตอบ
            <InfoTip
              label="มาตรฐานคุ้มครองข้อมูลกลุ่มย่อย"
              title="การคุ้มครองข้อมูลกลุ่มย่อย (Small-Cell Suppression)"
              text={ETHICS_SUPPRESSION_TIP_TEXT}
              align="start"
            />
          </h2>
          <p className="pa-card-subtitle">
            สรุปลักษณะกลุ่มตัวอย่างจากข้อมูลโปรไฟล์แบบนามแฝง (ไม่มีข้อมูลระบุตัวตนส่วนบุคคล)
          </p>
        </div>

        <Link href="/ethics" className="pa-ethics-link pa-print-hide">
          <ShieldIcon size={15} />
          <span>
            {totalSuppressedBuckets > 0
              ? `คุ้มครอง n < ${SMALL_CELL_THRESHOLD} (${totalSuppressedBuckets} กลุ่ม) · มาตรฐาน /ethics`
              : `มาตรฐานจริยธรรม n < ${SMALL_CELL_THRESHOLD} (/ethics)`}
          </span>
        </Link>
      </div>

      <div className="pa-demo-grid">
        {summaries.map((summary) => (
          <DemographicDimensionCard key={summary.dimension} summary={summary} />
        ))}
      </div>
    </section>
  );
}

function DemographicCrossTabSection({
  questions,
  responses,
}: {
  questions: readonly AnalyticsQuestionInput[];
  responses: readonly ProjectAnalyticsResponseItem[];
}) {
  const supportedQuestions = useMemo(
    () =>
      questions
        .map((q, idx) => ({ question: q, number: idx + 1 }))
        .filter(({ question }) =>
          isCrossTabSupportedQuestionType(question.questionType),
        ),
    [questions],
  );

  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    () => supportedQuestions[0]?.question.id ?? '',
  );
  const [dimension, setDimension] = useState<DemographicDimension>('gender');

  const activeEntry = useMemo(() => {
    return (
      supportedQuestions.find((entry) => entry.question.id === selectedQuestionId) ??
      supportedQuestions[0] ??
      null
    );
  }, [supportedQuestions, selectedQuestionId]);

  const crossTab = useMemo(() => {
    if (!activeEntry) return null;
    return buildDemographicCrossTab(
      activeEntry.question,
      responses,
      dimension,
      SMALL_CELL_THRESHOLD,
    );
  }, [activeEntry, responses, dimension]);

  if (supportedQuestions.length === 0 || !activeEntry || !crossTab) {
    return null;
  }

  return (
    <section
      className="pa-crosstab-card"
      aria-labelledby="pa-crosstab-heading"
    >
      <div className="pa-section-card-head">
        <div>
          <h2 id="pa-crosstab-heading" className="pa-card-title">
            วิเคราะห์ไขว้ตามกลุ่มประชากร (Cross-Tab)
            <InfoTip
              label="อธิบายตารางวิเคราะห์ไขว้และการคุ้มครอง n < 5"
              title="ตารางวิเคราะห์ไขว้พร้อมการคุ้มครองกลุ่มย่อย"
              text={ETHICS_SUPPRESSION_TIP_TEXT}
              align="start"
            />
          </h2>
          <p className="pa-card-subtitle">
            เปรียบเทียบการแจกแจงคำตอบในแต่ละกลุ่มประชากร โดยแสดงสัดส่วนร้อยละเทียบกับจำนวนผู้ตอบในแต่ละคอลัมน์
          </p>
        </div>

        <Link href="/ethics" className="pa-ethics-link pa-print-hide">
          <ShieldIcon size={15} />
          <span>นโยบายจริยธรรมการวิจัย (/ethics)</span>
        </Link>
      </div>

      {/* Controls: Question Selector + Dimension Selector */}
      <div className="pa-crosstab-controls pa-print-hide">
        <div className="pa-crosstab-field">
          <label htmlFor="pa-crosstab-question" className="pa-crosstab-label">
            เลือกคำถาม
          </label>
          <select
            id="pa-crosstab-question"
            className="pa-select pa-crosstab-select"
            value={activeEntry.question.id}
            onChange={(e) => setSelectedQuestionId(e.target.value)}
          >
            {supportedQuestions.map(({ question, number }) => (
              <option key={question.id} value={question.id}>
                ข้อที่ {number}: {question.text}
              </option>
            ))}
          </select>
        </div>

        <div className="pa-crosstab-field">
          <span className="pa-crosstab-label">มิติกลุ่มประชากร</span>
          <div
            className="pa-dim-group"
            role="group"
            aria-label="เลือกมิติกลุ่มประชากรสำหรับตารางไขว้"
          >
            {DEMOGRAPHIC_DIMENSIONS.map((dim) => (
              <button
                key={dim}
                type="button"
                className="pa-dim-btn"
                aria-pressed={dimension === dim}
                onClick={() => setDimension(dim)}
              >
                {DEMOGRAPHIC_DIMENSION_LABELS[dim]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Active Cross-Tab Caption (helpful for both screen & A4 print) */}
      <div className="pa-crosstab-caption">
        <span>
          <strong>ข้อที่ {activeEntry.number}:</strong> {crossTab.questionText}
        </span>
        <span className="pa-crosstab-caption-dim">
          แยกตาม{crossTab.dimensionLabel} · ตอบแล้ว{' '}
          {crossTab.totalAnswered > 0 && crossTab.totalAnswered < crossTab.threshold
            ? `< ${crossTab.threshold}`
            : crossTab.totalAnswered.toLocaleString('th-TH')}{' '}
          คน
        </span>
      </div>

      {/* Ethics Protection Shield Notice */}
      {crossTab.ethicsProtectionApplied && (
        <div className="pa-ethics-shield" role="status">
          <div className="pa-ethics-shield-left">
            <span className="pa-ethics-shield-icon" aria-hidden="true">
              <ShieldIcon size={17} />
            </span>
            <div>
              <strong>
                เปิดใช้เกราะคุ้มครองจริยธรรมการวิจัย (Small-Cell Suppression n &lt;{' '}
                {crossTab.threshold})
              </strong>
              <p>
                ระบบระงับการแสดงผลจำนวน{' '}
                {crossTab.totalSuppressedCells.toLocaleString('th-TH')} เซลล์
                {crossTab.complementarySuppressedCells > 0
                  ? ` (รวมเซลล์ระงับเสริม ${crossTab.complementarySuppressedCells} เซลล์เพื่อป้องกันการคำนวณย้อนกลับ)`
                  : ''}{' '}
                ตามมาตรฐาน PDPA และ{' '}
                <Link href="/ethics" className="pa-inline-ethics-link">
                  นโยบายจริยธรรมการวิจัย (/ethics)
                </Link>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Responsive Horizontal-Scroll-Safe Cross-Tab Matrix */}
      {crossTab.columns.length === 0 ? (
        <p className="pa-no-answer">
          ยังไม่มีคำตอบสำหรับข้อนี้ในช่วงข้อมูลที่เลือก
        </p>
      ) : (
        <div
          className="pa-crosstab-scroll"
          role="region"
          aria-label={`ตารางวิเคราะห์ไขว้ข้อที่ ${activeEntry.number} แยกตาม${crossTab.dimensionLabel}`}
          tabIndex={0}
        >
          <table className="pa-crosstab-table">
            <thead>
              <tr>
                <th scope="col" className="pa-ct-sticky-col">
                  ตัวเลือก / คะแนน
                </th>
                {crossTab.columns.map((col) => (
                  <th key={col.key} scope="col" className="pa-ct-num-col">
                    <span className="pa-ct-col-title">{col.label}</span>
                    <span className="pa-ct-col-n">
                      n = {col.displayTotal}
                    </span>
                  </th>
                ))}
                <th scope="col" className="pa-ct-total-col">
                  <span className="pa-ct-col-title">รวม</span>
                  <span className="pa-ct-col-n">
                    n ={' '}
                    {crossTab.totalAnswered > 0 &&
                    crossTab.totalAnswered < crossTab.threshold
                      ? `< ${crossTab.threshold}`
                      : crossTab.totalAnswered.toLocaleString('th-TH')}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {crossTab.rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className="pa-ct-sticky-col pa-ct-row-label">
                    {row.label}
                  </th>
                  {row.cells.map((cell) => (
                    <td key={cell.columnKey} className="pa-ct-cell">
                      {cell.suppressed ? (
                        <div className="pa-suppressed-cell">
                          <span
                            className="pa-suppressed-badge"
                            data-reason={cell.suppressionReason ?? 'primary'}
                          >
                            {cell.displayCount}
                          </span>
                          <InfoTip
                            label="เหตุผลการระงับเซลล์ข้อมูลกลุ่มย่อย"
                            title={
                              cell.suppressionReason === 'complementary'
                                ? 'การระงับเซลล์เสริม (Complementary Suppression)'
                                : `การระงับข้อมูลกลุ่มย่อย (n < ${crossTab.threshold})`
                            }
                            text={
                              cell.suppressionReason === 'complementary'
                                ? 'ระงับเซลล์นี้เพิ่มเติมเพราะมีเซลล์ถูกระงับเพียง 1 ช่องในแถวหรือคอลัมน์เดียวกัน เพื่อป้องกันการลบจากยอดรวมเพื่อคำนวณค่าจริง ตามมาตรฐาน PDPA และ /ethics'
                                : ETHICS_SUPPRESSION_TIP_TEXT
                            }
                            align="center"
                          />
                        </div>
                      ) : (
                        <div className="pa-ct-metric">
                          <div className="pa-ct-metric-top">
                            <strong>{cell.displayCount}</strong>
                            <span>({cell.displayPercent})</span>
                          </div>
                          <div className="pa-ct-bar-track" role="presentation">
                            <div
                              className="pa-ct-bar-fill"
                              style={{
                                transform: `scaleX(${Math.min(1, Math.max(0, (cell.percent ?? 0) / 100))})`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </td>
                  ))}
                  <td className="pa-ct-cell pa-ct-total-cell">
                    {row.totalSuppressed ? (
                      <span
                        className="pa-suppressed-badge"
                        data-reason="primary"
                      >
                        {row.displayTotal}
                      </span>
                    ) : (
                      <div className="pa-ct-metric">
                        <div className="pa-ct-metric-top">
                          <strong>{row.displayTotal}</strong>
                          <span>({row.displayTotalPercent})</span>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="pa-ct-sticky-col">
                  รวมผู้ตอบในกลุ่ม
                </th>
                {crossTab.columns.map((col) => (
                  <td key={col.key} className="pa-ct-foot-cell">
                    {col.suppressed ? (
                      <span className="pa-suppressed-badge" data-reason="primary">
                        {col.displayTotal}
                      </span>
                    ) : (
                      <strong>{col.displayTotal}</strong>
                    )}
                  </td>
                ))}
                <td className="pa-ct-foot-cell pa-ct-total-cell">
                  <strong>
                    {crossTab.totalAnswered > 0 &&
                    crossTab.totalAnswered < crossTab.threshold
                      ? `< ${crossTab.threshold}`
                      : crossTab.totalAnswered.toLocaleString('th-TH')}
                  </strong>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

function QuestionAnalyticsCard({
  item,
  index,
}: {
  item: QuestionAnalyticsResult;
  index: number;
}) {
  const [textQuery, setTextQuery] = useState('');
  const [expanded, setExpanded] = useState(false);

  const typeLabel =
    questionTypeLabels[item.questionType as keyof typeof questionTypeLabels] ??
    item.questionType;

  const filteredTexts = useMemo(() => {
    const entries = item.textEntries ?? [];
    const q = textQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) => entry.toLowerCase().includes(q));
  }, [item.textEntries, textQuery]);

  const maxChoiceCount = useMemo(() => {
    if (!item.choiceRows || item.choiceRows.length === 0) return 0;
    return Math.max(...item.choiceRows.map((row) => row.count));
  }, [item.choiceRows]);

  const visibleTexts = expanded ? filteredTexts : filteredTexts.slice(0, 8);
  const hiddenTextCount = Math.max(0, filteredTexts.length - visibleTexts.length);

  return (
    <article className="pa-q-card">
      <header className="pa-q-head">
        <div className="pa-q-title-wrap">
          <span className="pa-q-index" aria-label={`ข้อที่ ${index + 1}`}>
            {index + 1}
          </span>
          <div style={{ minWidth: 0 }}>
            <h3 className="pa-q-title">{item.text}</h3>
            <div className="pa-q-meta">
              <span className="pa-q-tag">{typeLabel}</span>
              {item.isScreening && (
                <span className="pa-q-tag pa-q-tag-screening">
                  ข้อตรวจความตั้งใจ
                </span>
              )}
              {item.isRequired && <span>บังคับตอบ</span>}
            </div>
          </div>
        </div>

        <div className="pa-q-counts">
          <span>
            ตอบแล้ว <strong>{item.answeredCount.toLocaleString('th-TH')}</strong>
          </span>
          {item.skippedCount > 0 && (
            <span>· ข้าม {item.skippedCount.toLocaleString('th-TH')}</span>
          )}
        </div>
      </header>

      {/* Choice / Multiple Choice / Yes-No */}
      {item.choiceRows && (
        item.answeredCount === 0 ? (
          <p className="pa-no-answer">ยังไม่มีคำตอบสำหรับข้อนี้ในช่วงข้อมูลที่เลือก</p>
        ) : (
          <div className="pa-bars">
            {item.choiceRows.map((row) => {
              const isLeading = maxChoiceCount > 0 && row.count === maxChoiceCount;
              return (
                <div
                  key={row.key}
                  className="pa-bar-row"
                  data-leading={isLeading ? 'true' : 'false'}
                >
                  <div className="pa-bar-top">
                    <span className="pa-bar-label">{row.label}</span>
                    <span className="pa-bar-stat">
                      <strong>{row.count.toLocaleString('th-TH')}</strong> คน ({row.percent}%)
                    </span>
                  </div>
                  <div className="pa-bar-track" role="presentation">
                    <div
                      className="pa-bar-fill"
                      style={{
                        transform: `scaleX(${Math.min(1, Math.max(0, row.percent / 100))})`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* Rating (1–5) */}
      {item.ratingSummary && (
        item.answeredCount === 0 ? (
          <p className="pa-no-answer">ยังไม่มีคะแนนสำหรับข้อนี้ในช่วงข้อมูลที่เลือก</p>
        ) : (
          <div className="pa-rating-layout">
            <div className="pa-rating-summary">
              <div className="pa-rating-score">
                {item.ratingSummary.average.toFixed(1)}
                <span> / 5</span>
              </div>
              <div
                className="pa-rating-stars"
                aria-label={`คะแนนเฉลี่ย ${item.ratingSummary.average} จาก 5`}
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    style={{
                      opacity: star <= Math.round(item.ratingSummary!.average) ? 1 : 0.25,
                    }}
                  >
                    ★
                  </span>
                ))}
              </div>
              <div className="pa-rating-sub">
                มัธยฐาน {item.ratingSummary.median} · {item.answeredCount.toLocaleString('th-TH')} คน
              </div>
            </div>

            <div className="pa-rating-bars">
              {item.ratingSummary.distribution.map((row) => (
                <div key={row.score} className="pa-rating-row">
                  <span className="pa-rating-level">{row.score} ดาว</span>
                  <div className="pa-bar-track" role="presentation">
                    <div
                      className="pa-bar-fill"
                      style={{
                        transform: `scaleX(${Math.min(1, Math.max(0, row.percent / 100))})`,
                      }}
                    />
                  </div>
                  <span className="pa-rating-count">
                    {row.count.toLocaleString('th-TH')} ({row.percent}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )
      )}

      {/* Numeric Summary */}
      {item.questionType === 'number' && (
        !item.numberSummary ? (
          <p className="pa-no-answer">ยังไม่มีคำตอบตัวเลขสำหรับข้อนี้ในช่วงข้อมูลที่เลือก</p>
        ) : (
          <div className="pa-num-grid">
            <div className="pa-num-cell">
              <small>ค่าต่ำสุด</small>
              <strong>{formatNumberThai(item.numberSummary.min)}</strong>
            </div>
            <div className="pa-num-cell">
              <small>ค่าเฉลี่ย</small>
              <strong>{formatNumberThai(item.numberSummary.average)}</strong>
            </div>
            <div className="pa-num-cell">
              <small>มัธยฐาน</small>
              <strong>{formatNumberThai(item.numberSummary.median)}</strong>
            </div>
            <div className="pa-num-cell">
              <small>ค่าสูงสุด</small>
              <strong>{formatNumberThai(item.numberSummary.max)}</strong>
            </div>
          </div>
        )
      )}

      {/* Open-Ended Text & Date */}
      {item.textEntries && (
        item.textEntries.length === 0 ? (
          <p className="pa-no-answer">ยังไม่มีข้อความคำตอบสำหรับข้อนี้ในช่วงข้อมูลที่เลือก</p>
        ) : (
          <div className="pa-text-wrap">
            {item.textEntries.length > 5 && (
              <input
                type="search"
                className="pa-text-filter"
                value={textQuery}
                onChange={(e) => {
                  setTextQuery(e.target.value);
                  setExpanded(false);
                }}
                placeholder={`ค้นหาใน ${item.textEntries.length} คำตอบข้อความ...`}
                aria-label={`ค้นหาคำตอบในข้อ ${index + 1}`}
              />
            )}

            {visibleTexts.length === 0 ? (
              <p className="pa-no-answer">ไม่พบคำตอบที่ตรงกับคำค้นหา</p>
            ) : (
              <ul className="pa-text-list">
                {visibleTexts.map((entry, idx) => (
                  <li key={idx} className="pa-text-item">
                    {entry}
                  </li>
                ))}
              </ul>
            )}

            {hiddenTextCount > 0 && (
              <button
                type="button"
                className="pa-more-btn"
                onClick={() => setExpanded(true)}
              >
                แสดงคำตอบเพิ่มเติมอีก {hiddenTextCount.toLocaleString('th-TH')} รายการ
              </button>
            )}
            {expanded && filteredTexts.length > 8 && (
              <button
                type="button"
                className="pa-more-btn"
                onClick={() => setExpanded(false)}
              >
                ย่อรายการคำตอบ
              </button>
            )}
          </div>
        )
      )}
    </article>
  );
}

export function ProjectAnalyticsClient({
  project,
  questions,
  responses,
  quotaTarget,
  quotaFilled,
}: {
  project: ProjectHeaderSummary;
  questions: AnalyticsQuestionInput[];
  responses: ProjectAnalyticsResponseItem[];
  quotaTarget: number;
  quotaFilled: number;
}) {
  const [scope, setScope] = useState<ScopeFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [search, setSearch] = useState('');

  const approvedResponses = useMemo(
    () =>
      responses.filter((r) => r.status === 'APPROVED' || r.status === 'PAID'),
    [responses],
  );

  const scopedResponses = scope === 'approved' ? approvedResponses : responses;

  const stats = useMemo(() => {
    const durations = scopedResponses
      .map((r) => r.durationSeconds)
      .filter((d): d is number => typeof d === 'number' && d > 0)
      .sort((a, b) => a - b);

    const avgDuration =
      durations.length > 0
        ? Math.round(durations.reduce((s, v) => s + v, 0) / durations.length)
        : 0;
    const medianDuration = computeMedian(durations);

    const scores = scopedResponses
      .map((r) => r.qualityScore)
      .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
    const avgQuality =
      scores.length > 0
        ? Math.round(scores.reduce((s, v) => s + v, 0) / scores.length)
        : null;

    const flagCounts = new Map<string, number>();
    let flaggedResponses = 0;
    for (const r of scopedResponses) {
      if (r.flags.length > 0) flaggedResponses += 1;
      for (const code of r.flags) {
        flagCounts.set(code, (flagCounts.get(code) ?? 0) + 1);
      }
    }

    return {
      avgDuration,
      medianDuration,
      avgQuality,
      flaggedResponses,
      flagEntries: Array.from(flagCounts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [scopedResponses]);

  const analytics = useMemo(
    () => aggregateQuestionAnalytics(questions, scopedResponses),
    [questions, scopedResponses],
  );

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return analytics
      .map((item, globalIndex) => ({ item, globalIndex }))
      .filter(({ item }) => {
        if (!matchesTypeFilter(item.questionType, typeFilter)) return false;
        if (!q) return true;
        return (
          item.text.toLowerCase().includes(q) ||
          item.sectionTitle.toLowerCase().includes(q)
        );
      });
  }, [analytics, typeFilter, search]);

  const groupedBySection = useMemo(() => {
    const groups: Array<{
      sectionTitle: string;
      items: Array<{ item: QuestionAnalyticsResult; globalIndex: number }>;
    }> = [];
    for (const entry of filteredQuestions) {
      const last = groups[groups.length - 1];
      if (last && last.sectionTitle === entry.item.sectionTitle) {
        last.items.push(entry);
      } else {
        groups.push({ sectionTitle: entry.item.sectionTitle, items: [entry] });
      }
    }
    return groups;
  }, [filteredQuestions]);

  const distinctSectionCount = useMemo(
    () => new Set(questions.map((q) => q.sectionTitle)).size,
    [questions],
  );

  const quotaPercent =
    quotaTarget > 0
      ? Math.min(100, Math.round((quotaFilled / quotaTarget) * 100))
      : 0;

  const handlePrintReport = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div className="cp-view pa-report-root">
      {/* Print-only Executive Research Report Masthead */}
      <div className="pa-print-header" aria-hidden="true">
        <div className="pa-print-brand">
          รายงานสรุปผลวิเคราะห์การวิจัย · TobDee (ตอบดี)
        </div>
        <h1 className="pa-print-title">{project.title}</h1>
        <p className="pa-print-meta">
          {categoryLabel(project.category)}
          {project.institution_name ? ` · ${project.institution_name}` : ''} · ขอบเขต:{' '}
          {scope === 'approved' ? 'เฉพาะคำตอบที่อนุมัติแล้ว' : 'คำตอบที่ส่งทั้งหมด'} (n ={' '}
          {scopedResponses.length.toLocaleString('th-TH')})
        </p>
        <p className="pa-print-ethics">
          ข้อมูลแบบนามแฝงเฉพาะโครงการ · ปกป้องข้อมูลกลุ่มย่อย n &lt; {SMALL_CELL_THRESHOLD}{' '}
          ตามมาตรฐานจริยธรรมการวิจัย (/ethics) และ PDPA
        </p>
      </div>

      <ProjectSectionHeader
        project={project}
        active="analytics"
        responseCount={responses.length}
      />

      {/* Executive Report Action Bar */}
      <div className="pa-report-actions pa-print-hide">
        <div className="pa-report-actions-note">
          <ShieldIcon size={15} />
          <span>
            วิเคราะห์บนข้อมูลนามแฝงพร้อมเกราะคุ้มครองกลุ่มย่อย n &lt;{' '}
            {SMALL_CELL_THRESHOLD} ·{' '}
            <Link href="/ethics" className="pa-inline-ethics-link">
              มาตรฐาน /ethics
            </Link>
          </span>
        </div>
        <button
          type="button"
          className="cp-btn-secondary pa-print-btn"
          onClick={handlePrintReport}
        >
          <PrintIcon size={15} />
          <span>พิมพ์ / บันทึก PDF รายงานสรุป</span>
        </button>
      </div>

      {/* Top KPI Summary Strip */}
      <div className="cp-kpis">
        <div className="cp-kpi cp-kpi-accent">
          <div>
            <small className="pa-kpi-label">
              คำตอบที่นำมาวิเคราะห์
              <InfoTip
                label="ขอบเขตคำตอบที่นับในกราฟ"
                title="ขอบเขตคำตอบที่นับในกราฟ"
                text="นับเฉพาะคำตอบที่ส่งเข้าสู่ระบบแล้ว โดยคัดรายการที่ผู้ตอบถอนความยินยอมและคำตอบที่ไม่ผ่านเกณฑ์สิ้นสุดออกอัตโนมัติ คุณสามารถสลับดูเฉพาะคำตอบที่อนุมัติแล้วได้จากตัวกรองด้านล่าง"
                align="start"
              />
            </small>
            <strong>{scopedResponses.length.toLocaleString('th-TH')}</strong>
            <span className="cp-kpi-sub">
              อนุมัติแล้ว {approvedResponses.length.toLocaleString('th-TH')} จาก{' '}
              {responses.length.toLocaleString('th-TH')} รายการ
            </span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="responses" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>ความคืบหน้าโควตา</small>
            <strong>{quotaTarget > 0 ? `${quotaPercent}%` : '–'}</strong>
            <span className="cp-kpi-sub">
              {quotaTarget > 0
                ? `${quotaFilled.toLocaleString('th-TH')} / ${quotaTarget.toLocaleString('th-TH')} คน`
                : 'ยังไม่ได้ตั้งเป้าหมายโควตา'}
            </span>
          </div>
          <span className="cp-kpi-icon cp-kpi-icon-mint" aria-hidden="true">
            <Icon name="analytics" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>เวลาตอบเฉลี่ย</small>
            <strong>{formatDurationThai(stats.avgDuration)}</strong>
            <span className="cp-kpi-sub">
              {stats.medianDuration > 0
                ? `ค่ามัธยฐาน ${formatDurationThai(stats.medianDuration)}`
                : 'ยังไม่มีข้อมูลเวลาตอบ'}
            </span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="clock" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small className="pa-kpi-label">
              คะแนนคุณภาพเฉลี่ย
              <InfoTip
                label="เกณฑ์ตรวจคุณภาพอัตโนมัติ"
                title="ระบบตรวจคุณภาพอัตโนมัติ"
                text={AUTOMATED_QUALITY_CRITERIA_COPY}
                align="end"
              />
            </small>
            <strong>
              {scopedResponses.length === 0
                ? 'ยังไม่มีข้อมูล'
                : stats.avgQuality !== null
                  ? `${stats.avgQuality} / 100`
                  : 'ยังประเมินไม่ได้'}
            </strong>
            <span className="cp-kpi-sub">
              {scopedResponses.length === 0
                ? 'ยังไม่มีคำตอบสำหรับประเมินคุณภาพ'
                : stats.flaggedResponses > 0
                  ? `พบสัญญาณแจ้งเตือน ${stats.flaggedResponses.toLocaleString('th-TH')} รายการ`
                  : stats.avgQuality !== null
                    ? 'ไม่พบสัญญาณผิดปกติ'
                    : 'อยู่ระหว่างรอผลประเมินคุณภาพ'}
            </span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="privacy" size={21} />
          </span>
        </div>
      </div>

      {/* Empty states */}
      {questions.length === 0 ? (
        <section className="cp-card cp-empty">
          <DeeDee pose="sit" placement="empty" />
          <h3>ยังไม่มีคำถามในแบบสอบถามนี้</h3>
          <p>เริ่มออกแบบคำถามและเผยแพร่โครงการ เพื่อให้ระบบสรุปสถิติและกราฟวิเคราะห์รายข้อให้อัตโนมัติ</p>
          <Link href={`/my-surveys/${project.id}/edit`} className="cp-btn-primary">
            <Icon name="create" size={16} /> ออกแบบคำถาม
          </Link>
        </section>
      ) : responses.length === 0 ? (
        <section className="cp-card cp-empty">
          <DeeDee pose="sit" placement="empty" />
          <h3>ยังไม่มีคำตอบสำหรับวิเคราะห์</h3>
          <p>
            เมื่อเริ่มมีผู้ตอบส่งแบบสอบถาม ระบบจะสร้างกราฟแจกแจงตัวเลือก ค่าเฉลี่ยคะแนน
            สถิติตัวเลข และรายการคำตอบข้อความแบบนามแฝงให้โดยอัตโนมัติ
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Link href={`/my-surveys/${project.id}/settings`} className="cp-btn-primary">
              ตั้งค่าและเผยแพร่
            </Link>
            <Link href={`/my-surveys/${project.id}/edit`} className="cp-btn-secondary">
              ตรวจทานคำถาม
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Compact Quality Signals Summary */}
          {stats.flagEntries.length > 0 && (
            <div className="pa-quality-strip" role="status">
              <div className="pa-quality-strip-left">
                <span className="pa-quality-strip-title">
                  สัญญาณคุณภาพที่ตรวจพบในชุดข้อมูลนี้:
                </span>
                {stats.flagEntries.map(([code, count]) => (
                  <span key={code} className="pa-quality-chip">
                    {qualityFlagLabel(code)} · {count}
                  </span>
                ))}
              </div>
              <Link
                href={`/my-surveys/${project.id}/responses`}
                className="cp-btn-secondary pa-print-hide"
              >
                ตรวจสอบรายรายการ
              </Link>
            </div>
          )}

          {/* Scope + Type + Search Toolbar */}
          <div className="pa-toolbar pa-print-hide">
            <div
              className="pa-scope-group"
              role="group"
              aria-label="เลือกชุดคำตอบที่นำมาวิเคราะห์"
            >
              <button
                type="button"
                className="pa-scope-btn"
                aria-pressed={scope === 'all'}
                onClick={() => setScope('all')}
              >
                คำตอบที่ส่งทั้งหมด ({responses.length.toLocaleString('th-TH')})
              </button>
              <button
                type="button"
                className="pa-scope-btn"
                aria-pressed={scope === 'approved'}
                onClick={() => setScope('approved')}
              >
                เฉพาะที่อนุมัติแล้ว ({approvedResponses.length.toLocaleString('th-TH')})
              </button>
            </div>

            <div className="pa-filter-controls">
              <select
                className="pa-select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                aria-label="กรองตามประเภทคำถาม"
              >
                <option value="all">ทุกประเภทคำถาม ({questions.length})</option>
                <option value="choice">ตัวเลือก / ใช่-ไม่ใช่</option>
                <option value="rating">ให้คะแนน (1–5)</option>
                <option value="number">ตัวเลข</option>
                <option value="text">ข้อความและวันที่</option>
              </select>

              <input
                type="search"
                className="pa-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาคำถาม..."
                aria-label="ค้นหาคำถาม"
              />
            </div>
          </div>

          {/* Demographic Overview Strip (respecting n < 5 suppression) */}
          {scopedResponses.length > 0 && (
            <DemographicOverviewStrip responses={scopedResponses} />
          )}

          {/* Interactive Demographic Cross-Tabulation */}
          {scopedResponses.length > 0 && (
            <DemographicCrossTabSection
              questions={questions}
              responses={scopedResponses}
            />
          )}

          {/* Per-Question Analytics Cards */}
          {filteredQuestions.length === 0 ? (
            <section className="cp-card cp-empty">
              <h3>ไม่พบคำถามตามเงื่อนไขที่เลือก</h3>
              <p>ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองประเภทคำถามเพื่อดูทั้งหมด</p>
              <button
                type="button"
                className="cp-btn-secondary"
                onClick={() => {
                  setTypeFilter('all');
                  setSearch('');
                }}
              >
                แสดงคำถามทั้งหมด
              </button>
            </section>
          ) : (
            groupedBySection.map((group) => (
              <section key={group.sectionTitle} className="pa-section-block">
                {distinctSectionCount > 1 && (
                  <div className="pa-section-heading">
                    <h2>{group.sectionTitle}</h2>
                    <span>{group.items.length} ข้อ</span>
                  </div>
                )}
                <div className="pa-q-list">
                  {group.items.map(({ item, globalIndex }) => (
                    <QuestionAnalyticsCard
                      key={item.questionId}
                      item={item}
                      index={globalIndex}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
