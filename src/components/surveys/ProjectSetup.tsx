'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
} from '@/modules/profiles/options';
import {
  calculateProjectPricingBreakdown,
  calculateResponseCostSatang,
} from '@/modules/config/pricing';
import { ErrorState, SlowLoadNotice } from '@/components/ui/StateBlocks';
import {
  type Publication,
  satangFromInput,
  documentNames,
} from '@/modules/surveys/publication';
import {
  normalizeTargetCriteria,
  summarizeTargetCriteriaGroups,
  type TargetCriteria,
} from '@/modules/surveys/targeting';
import {
  categoryLabel,
  projectStatusMeta,
  researcherTypeLabel,
} from './collector-meta';
import {
  createMetadataDraft,
  ProjectMetadataForm,
  type ProjectMetadataDraft,
  type ProjectMetadataInput,
} from './ProjectMetadataForm';
import {
  computeWizardStepTones,
  resolveWizardStepFromLocation,
  WIZARD_STEPS,
  type WizardStepId,
} from './settings-wizard';
import { InfoTip } from '@/components/ui/InfoTip';
import './collector-pages.css';

const issues: Record<string, [string, WizardStepId | 'edit']> = {
  MISSING_QUESTIONS: ['เพิ่มคำถามอย่างน้อย 1 ข้อ', 'edit'],
  MISSING_CONSENT: ['เขียนคำชี้แจงและขอความยินยอม', 'edit'],
  MISSING_QUOTA: ['กำหนดจำนวนผู้ตอบ', 'budget'],
  MISSING_AI_ETHICS_SCREENING: ['ตรวจความเสี่ยงเบื้องต้น', 'ethics'],
  CATEGORY_BLOCKED_IN_MVP: ['หมวดหมู่โครงการยังไม่รองรับการเผยแพร่', 'metadata'],
  ETHICS_REVIEW_MISSING_OR_NOT_APPROVED: ['ต้องได้รับอนุมัติจริยธรรมจากผู้ตรวจ', 'ethics'],
  ETHICS_APPROVAL_EXPIRED: ['ผลอนุมัติหมดอายุ ต้องตรวจใหม่', 'ethics'],
  DOCUMENTS: ['ตรวจเอกสารที่ขาดหรือรอยืนยัน', 'ethics'],
  ADMIN_REVIEW_REQUIRED: ['ต้องได้รับอนุมัติจากผู้ดูแล', 'ethics'],
  INSUFFICIENT_PROJECT_FUNDING: ['งบประมาณยังไม่พอ', 'budget'],
  UNSUPPORTED: ['ตรวจเงื่อนไขเดิมที่ยังไม่รองรับ', 'target'],
  IN_REVIEW: ['รอผู้ตรวจดำเนินการ', 'ethics'],
  LOCKED: ['สถานะนี้ยังเผยแพร่ซ้ำไม่ได้', 'summary'],
};

const docStatus: Record<string, string> = {
  MISSING: 'ยังไม่ได้แนบ',
  UPLOADED: 'รอตรวจ',
  VERIFIED: 'ตรวจแล้ว',
  NEEDS_REVISION: 'ต้องแก้ไข',
  EXPIRED: 'หมดอายุ',
  REJECTED: 'ไม่ผ่าน',
};

const AGE_PRESETS: ReadonlyArray<{ label: string; min: string; max: string }> = [
  { label: 'ทุกช่วงอายุ', min: '', max: '' },
  { label: '20–24 ปี', min: '20', max: '24' },
  { label: '25–34 ปี', min: '25', max: '34' },
  { label: '35–49 ปี', min: '35', max: '49' },
  { label: '50 ปีขึ้นไป', min: '50', max: '' },
];

const publishedMessage = 'เผยแพร่โครงการแล้ว';
const PUBLISH_FETCH_TIMEOUT_MS = 15_000;
const PUBLISH_SLOW_THRESHOLD_MS = 5_000;

type LoadState = 'loading' | 'ready' | 'error' | 'timeout';

const money = (n: number) =>
  (n / 100).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + ' บาท';

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value];
}

function parseOptionalAge(raw: string): number | null | 'invalid' {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{1,2}$/.test(trimmed)) return 'invalid';
  const num = Number(trimmed);
  if (num < 20 || num > 99) return 'invalid';
  return num;
}

export function ProjectSetup({
  projectId,
  initialProject,
}: {
  projectId: string;
  initialProject: ProjectMetadataInput;
}) {
  const base = '/api/v1/my-surveys/' + projectId + '/';
  const stepperRef = useRef<HTMLDivElement>(null);

  const [savedProject, setSavedProject] =
    useState<ProjectMetadataInput>(initialProject);
  const [metadataDraft, setMetadataDraft] = useState<ProjectMetadataDraft>(() =>
    createMetadataDraft(initialProject),
  );

  const [activeStep, setActiveStep] = useState<WizardStepId>(() =>
    resolveWizardStepFromLocation({ projectStatus: initialProject.status }),
  );
  const [data, setData] = useState<Publication>();
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadErrorMessage, setLoadErrorMessage] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const hasLoadedRef = useRef(false);

  // Sync deep links (#metadata, #target, #budget, #ethics, #approval, #summary or ?step=...)
  useEffect(() => {
    const syncFromUrl = () => {
      const resolved = resolveWizardStepFromLocation({
        hash: window.location.hash,
        search: window.location.search,
        projectStatus: initialProject.status,
      });
      setActiveStep(resolved);
    };
    syncFromUrl();
    window.addEventListener('hashchange', syncFromUrl);
    return () => window.removeEventListener('hashchange', syncFromUrl);
  }, [initialProject.status]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;

    if (hasLoadedRef.current) {
      setIsRefreshing(true);
    } else {
      setLoadState('loading');
      setLoadErrorMessage('');
    }

    apiRequest<Publication>(base + 'publish', {
      timeoutMs: PUBLISH_FETCH_TIMEOUT_MS,
      signal: controller.signal,
    }).then((result) => {
      if (!current) return;
      if (result.ok) {
        hasLoadedRef.current = true;
        setData(result.data);
        setLoadState('ready');
        setLoadErrorMessage('');
        setError('');
      } else if (result.error.code === 'ERR_TIMEOUT') {
        const msg =
          'การโหลดข้อมูลโควตาและงบประมาณใช้เวลานานกว่าปกติ กรุณาลองโหลดใหม่อีกครั้ง';
        if (hasLoadedRef.current) {
          setError(msg);
        } else {
          setLoadState('timeout');
          setLoadErrorMessage(msg);
        }
      } else {
        const msg =
          'โหลดข้อมูลไม่ได้ ตรวจสิทธิ์เจ้าของและการเชื่อมต่อ แล้วลองอีกครั้ง';
        if (hasLoadedRef.current) {
          setError(msg);
        } else {
          setLoadState('error');
          setLoadErrorMessage(msg);
        }
      }
      setIsRefreshing(false);
      setBusy(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [base, reload]);

  const refresh = useCallback(() => {
    setError('');
    if (hasLoadedRef.current) {
      setIsRefreshing(true);
    } else {
      setLoadState('loading');
      setLoadErrorMessage('');
    }
    setReload((n) => n + 1);
  }, []);

  const goToStep = useCallback(
    (step: WizardStepId, options?: { preserveMessage?: boolean }) => {
      setActiveStep(step);
      if (!options?.preserveMessage) setMessage('');
      if (hasLoadedRef.current) {
        setError('');
      }
      if (typeof window !== 'undefined') {
        const nextUrl = `${window.location.pathname}${window.location.search}#${step}`;
        window.history.replaceState(null, '', nextUrl);
        const top = stepperRef.current?.getBoundingClientRect().top ?? 0;
        if (top < 0) {
          stepperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    },
    [],
  );

  const run = useCallback(
    async (task: () => Promise<boolean>, success: string): Promise<boolean> => {
      if (busy || !data?.sandbox || data.locked) return false;
      setBusy(true);
      setMessage('');
      setError('');
      try {
        if (await task()) {
          setMessage(success);
          refresh();
          return true;
        }
      } catch {
        /* Do not expose storage or server internals */
      }
      setError('ทำรายการไม่สำเร็จ กรุณาตรวจสถานะล่าสุดแล้วลองใหม่อีกครั้ง');
      setBusy(false);
      return false;
    },
    [busy, data, refresh],
  );

  const stepTones = useMemo(
    () =>
      computeWizardStepTones({
        title: metadataDraft.title,
        objective: metadataDraft.objective,
        publication: data,
      }),
    [metadataDraft.title, metadataDraft.objective, data],
  );

  return (
    <div className="cp-wiz-shell">
      {/* 5-Step Progress Stepper */}
      <div className="cp-wiz-stepper-bar" ref={stepperRef}>
        <nav className="cp-wiz-stepper" aria-label="ขั้นตอนการตั้งค่าและเผยแพร่">
          {WIZARD_STEPS.map((step) => {
            const active = activeStep === step.id;
            const tone = stepTones[step.id];
            return (
              <button
                key={step.id}
                type="button"
                className="cp-wiz-step-btn"
                data-active={active ? 'true' : 'false'}
                data-tone={tone}
                aria-current={active ? 'step' : undefined}
                onClick={() => goToStep(step.id)}
              >
                <span className="cp-wiz-step-num" aria-hidden="true">
                  {tone === 'done' && !active ? (
                    <svg
                      width="13"
                      height="13"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : (
                    step.order
                  )}
                </span>
                <span className="cp-wiz-step-label">{step.label}</span>
                <span className="cp-wiz-step-short">{step.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          className="cp-wiz-refresh-btn"
          disabled={busy || isRefreshing || (!data && loadState === 'loading')}
          onClick={refresh}
          title="อัปเดตสถานะล่าสุด"
          aria-label="อัปเดตสถานะล่าสุด"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={busy || isRefreshing || (!data && loadState === 'loading') ? 'cp-spin' : undefined}
            aria-hidden="true"
          >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          <span>{isRefreshing ? 'กำลังอัปเดต...' : 'รีเฟรช'}</span>
        </button>
      </div>

      {/* Inline Feedback Banners */}
      {message && (
        <div role="status" className="cp-notice cp-notice-success">
          {message}
          {!busy &&
            !error &&
            message === publishedMessage &&
            data?.versionPublished && <DeeDee pose="news" placement="inline" />}
        </div>
      )}

      {error && (
        <div role="alert" className="cp-notice cp-notice-error cp-notice-with-action">
          <span>{error}</span>
          <button
            type="button"
            className="cp-btn-ghost"
            disabled={isRefreshing || busy}
            onClick={refresh}
          >
            ลองโหลดใหม่
          </button>
        </div>
      )}

      {/* Step 1 renders immediately without blocking on /publish */}
      {activeStep === 'metadata' && (
        <ProjectMetadataForm
          project={savedProject}
          draft={metadataDraft}
          onChangeDraft={setMetadataDraft}
          onSaved={(updated) => {
            setSavedProject(updated);
            setMessage('บันทึกข้อมูลโครงการเรียบร้อยแล้ว');
            refresh();
          }}
          onNext={() => goToStep('target', { preserveMessage: true })}
          nextLabel="ถัดไป: กลุ่มเป้าหมาย"
        />
      )}

      {/* Steps 2–5 share publication state so switching steps never loses unsaved edits */}
      {activeStep !== 'metadata' && !data && loadState === 'loading' && (
        <section
          className="cp-card cp-wiz-loading"
          role="status"
          aria-busy="true"
          aria-label="กำลังโหลดข้อมูลโควตาและงบประมาณ"
        >
          <span className="sr-only">กำลังโหลดข้อมูลโควตาและงบประมาณ</span>
          <div className="td-shimmer cp-skel-bar" style={{ width: '36%', height: 22 }} />
          <div className="td-shimmer cp-skel-bar" style={{ width: '100%', height: 76 }} />
          <div className="td-shimmer cp-skel-bar" style={{ width: '100%', height: 76 }} />
          <SlowLoadNotice
            key={reload}
            delayMs={PUBLISH_SLOW_THRESHOLD_MS}
            message="กำลังโหลดข้อมูลโควตาและงบประมาณนานกว่าปกติ กรุณารอสักครู่หรือลองโหลดใหม่"
            retryLabel="ลองโหลดใหม่"
            onRetry={refresh}
          />
        </section>
      )}

      {activeStep !== 'metadata' && !data && (loadState === 'error' || loadState === 'timeout') && (
        <section className="cp-card cp-wiz-panel">
          <ErrorState
            title={
              loadState === 'timeout'
                ? 'โหลดข้อมูลโควตาและงบประมาณหมดเวลา'
                : 'โหลดข้อมูลโควตาและงบประมาณไม่สำเร็จ'
            }
            description={
              loadErrorMessage ||
              'ไม่สามารถดึงข้อมูลล่าสุดของโครงการได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองโหลดใหม่'
            }
            retryLabel="ลองโหลดใหม่"
            onRetry={refresh}
            retrying={isRefreshing}
            secondaryAction={{
              label: 'กลับไปข้อมูลโครงการ',
              onClick: () => goToStep('metadata'),
            }}
          />
        </section>
      )}

      {data && (
        <SettingsSteps
          key={
            data.updatedAt +
            ':' +
            data.projectStatus +
            ':' +
            data.available +
            ':' +
            data.screened +
            ':' +
            JSON.stringify(data.documents) +
            ':' +
            JSON.stringify(data.criteria)
          }
          activeStep={activeStep}
          project={savedProject}
          d={data}
          base={base}
          editor={'/my-surveys/' + projectId + '/edit'}
          busy={busy}
          run={run}
          goToStep={goToStep}
        />
      )}
    </div>
  );
}

function MultiChipGroup({
  legend,
  options,
  selected,
  disabled,
  onToggle,
}: {
  legend: string;
  options: readonly { value: string; label: string }[];
  selected: string[];
  disabled: boolean;
  onToggle: (value: string) => void;
}) {
  return (
    <div className="cp-target-group">
      <div className="cp-target-group-head">
        <span className="cp-target-label">{legend}</span>
        <span className="cp-hint">
          {selected.length === 0 ? 'ไม่จำกัด' : `เลือกไว้ ${selected.length}`}
        </span>
      </div>
      <div className="cp-chip-grid" role="group" aria-label={legend}>
        {options.map((opt) => {
          const active = selected.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              className="cp-choice-chip"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onToggle(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TargetAccordionCard({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="cp-wiz-accordion" data-open={open ? 'true' : 'false'}>
      <button
        type="button"
        className="cp-wiz-accordion-head"
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="cp-wiz-accordion-title">{title}</span>
        <span className="cp-wiz-accordion-meta">
          <span
            className={
              count > 0 ? 'cp-pill cp-pill-info' : 'cp-wiz-accordion-empty'
            }
          >
            {count > 0 ? `เลือก ${count} เงื่อนไข` : 'ไม่จำกัด'}
          </span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="cp-wiz-chevron"
            aria-hidden="true"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </span>
      </button>
      {open && <div className="cp-wiz-accordion-body">{children}</div>}
    </div>
  );
}

function SettingsSteps({
  activeStep,
  project,
  d,
  base,
  editor,
  busy,
  run,
  goToStep,
}: {
  activeStep: WizardStepId;
  project: ProjectMetadataInput;
  d: Publication;
  base: string;
  editor: string;
  busy: boolean;
  run: (task: () => Promise<boolean>, success: string) => Promise<boolean>;
  goToStep: (step: WizardStepId, options?: { preserveMessage?: boolean }) => void;
}) {
  const initialGenders = d.criteria.genders?.length
    ? d.criteria.genders
    : d.criteria.gender
      ? [d.criteria.gender]
      : [];
  const initialProvinces = d.criteria.provinces?.length
    ? d.criteria.provinces
    : d.criteria.province
      ? [d.criteria.province]
      : [];

  const [genders, setGenders] = useState<string[]>(initialGenders);
  const [regions, setRegions] = useState<string[]>(d.criteria.regions ?? []);
  const [provinces, setProvinces] = useState<string[]>(initialProvinces);
  const [provincePick, setProvincePick] = useState('');
  const [ageMin, setAgeMin] = useState(
    d.criteria.age_min !== undefined ? String(d.criteria.age_min) : '',
  );
  const [ageMax, setAgeMax] = useState(
    d.criteria.age_max !== undefined ? String(d.criteria.age_max) : '',
  );
  const [educationLevels, setEducationLevels] = useState<string[]>(
    d.criteria.education_levels ?? [],
  );
  const [occupations, setOccupations] = useState<string[]>(
    d.criteria.occupations ?? [],
  );
  const [incomeRanges, setIncomeRanges] = useState<string[]>(
    d.criteria.income_ranges ?? [],
  );
  const [interests, setInterests] = useState<string[]>(d.criteria.interests ?? []);

  const [target, setTarget] = useState(String(d.target || ''));
  const [reward, setReward] = useState((d.reward / 100).toFixed(2));
  const [confirm, setConfirm] = useState(false);

  // Accordion state inside Step 2: Basic open by default; Socio & Interests expand automatically if already configured
  const [openBasic, setOpenBasic] = useState(true);
  const [openSocio, setOpenSocio] = useState(
    () =>
      (d.criteria.education_levels?.length ?? 0) > 0 ||
      (d.criteria.occupations?.length ?? 0) > 0 ||
      (d.criteria.income_ranges?.length ?? 0) > 0,
  );
  const [openInterests, setOpenInterests] = useState(
    () => (d.criteria.interests?.length ?? 0) > 0,
  );

  const parsedAgeMin = parseOptionalAge(ageMin);
  const parsedAgeMax = parseOptionalAge(ageMax);
  const ageError =
    parsedAgeMin === 'invalid' || parsedAgeMax === 'invalid'
      ? 'ช่วงอายุต้องเป็นตัวเลขระหว่าง 20 ถึง 99 ปี'
      : parsedAgeMin !== null &&
          parsedAgeMax !== null &&
          parsedAgeMin > parsedAgeMax
        ? 'อายุสูงสุดต้องมากกว่าหรือเท่ากับอายุต่ำสุด'
        : null;

  const currentCriteria: TargetCriteria = useMemo(() => {
    const raw: TargetCriteria = {};
    if (genders.length > 0) raw.genders = genders;
    if (regions.length > 0) raw.regions = regions;
    if (provinces.length > 0) raw.provinces = provinces;
    if (typeof parsedAgeMin === 'number') raw.age_min = parsedAgeMin;
    if (typeof parsedAgeMax === 'number') raw.age_max = parsedAgeMax;
    if (educationLevels.length > 0) raw.education_levels = educationLevels;
    if (occupations.length > 0) raw.occupations = occupations;
    if (incomeRanges.length > 0) raw.income_ranges = incomeRanges;
    if (interests.length > 0) raw.interests = interests;
    return normalizeTargetCriteria(raw);
  }, [
    genders,
    regions,
    provinces,
    parsedAgeMin,
    parsedAgeMax,
    educationLevels,
    occupations,
    incomeRanges,
    interests,
  ]);

  const savedNormalized = useMemo(() => {
    const raw: TargetCriteria = { ...d.criteria };
    if (raw.gender && !raw.genders?.length) {
      raw.genders = [raw.gender];
      delete raw.gender;
    }
    if (raw.province && !raw.provinces?.length) {
      raw.provinces = [raw.province];
      delete raw.province;
    }
    return normalizeTargetCriteria(raw);
  }, [d.criteria]);

  const count = Number(target);
  const satang = satangFromInput(reward);
  const cost =
    satang !== null && /^\d+$/.test(target) && count >= 1 && count <= 100000
      ? calculateResponseCostSatang(satang, d.bps)
      : null;

  const criteriaChanged =
    JSON.stringify(currentCriteria) !== JSON.stringify(savedNormalized);
  const budgetChanged = count !== d.target || satang !== d.reward;
  const dirty = budgetChanged || criteriaChanged;

  const isFieldsetDisabled = busy || d.locked || d.settingsFrozen;
  const disabled = busy || d.locked || !d.sandbox || !d.supported;
  const blocked = disabled || dirty;
  const shortfall = Math.max(0, d.required - d.available);
  const amount = Math.min(shortfall, 100000000);
  const published = d.versionPublished;
  const snapshot = {
    versionId: d.versionId,
    updatedAt: d.updatedAt,
    required: d.required,
  };
  const st = projectStatusMeta(d.projectStatus);

  const basicCount =
    (typeof parsedAgeMin === 'number' || typeof parsedAgeMax === 'number' ? 1 : 0) +
    (genders.length > 0 ? 1 : 0) +
    (regions.length > 0 ? 1 : 0) +
    (provinces.length > 0 ? 1 : 0);
  const socioCount =
    (educationLevels.length > 0 ? 1 : 0) +
    (occupations.length > 0 ? 1 : 0) +
    (incomeRanges.length > 0 ? 1 : 0);
  const interestsCount = interests.length > 0 ? 1 : 0;
  const totalSelectedGroups = basicCount + socioCount + interestsCount;

  const savedSummaryGroups = useMemo(
    () => summarizeTargetCriteriaGroups(d.criteria),
    [d.criteria],
  );

  type ReadinessStatus = 'done' | 'pending' | 'missing';
  interface ReadinessItem {
    key: string;
    title: string;
    detail: string;
    status: ReadinessStatus;
    stepTarget?: WizardStepId;
    href?: string;
    ctaLabel: string;
  }

  const readinessItems = useMemo<ReadinessItem[]>(() => {
    const hasBlocker = (code: string) => d.blockers.includes(code);
    const hasEthicsBlocker = d.blockers.some(
      (b) => b.startsWith('ETHICS_') || b === 'DOCUMENTS',
    );

    const items: ReadinessItem[] = [
      {
        key: 'questions',
        title: 'คำถามในแบบสอบถาม',
        detail:
          !hasBlocker('MISSING_QUESTIONS') && d.questionCount > 0
            ? `${d.questionCount} ข้อ · ประมาณ ${d.minutes} นาที`
            : 'ต้องเพิ่มอย่างน้อย 1 ข้อ',
        status:
          !hasBlocker('MISSING_QUESTIONS') && d.questionCount > 0
            ? 'done'
            : 'missing',
        href: editor,
        ctaLabel:
          !hasBlocker('MISSING_QUESTIONS') && d.questionCount > 0
            ? 'แก้ไขคำถาม'
            : 'เพิ่มคำถาม',
      },
      {
        key: 'consent',
        title: 'คำชี้แจงและขอความยินยอม',
        detail: !hasBlocker('MISSING_CONSENT')
          ? 'ตั้งค่าเรียบร้อยแล้ว'
          : 'ยังไม่ได้ระบุข้อความขอความยินยอม',
        status: !hasBlocker('MISSING_CONSENT') ? 'done' : 'missing',
        href: editor,
        ctaLabel: !hasBlocker('MISSING_CONSENT') ? 'ตรวจสอบ' : 'ตั้งค่า',
      },
      {
        key: 'quota',
        title: 'กลุ่มเป้าหมายและโควตา',
        detail:
          !hasBlocker('MISSING_QUOTA') && !hasBlocker('UNSUPPORTED') && d.target > 0
            ? `${d.target.toLocaleString()} คน · รางวัล ${money(d.reward)}/คน`
            : 'ยังไม่ได้กำหนดจำนวนผู้ตอบ',
        status:
          !hasBlocker('MISSING_QUOTA') && !hasBlocker('UNSUPPORTED') && d.target > 0
            ? 'done'
            : 'missing',
        stepTarget: hasBlocker('UNSUPPORTED') ? 'target' : 'budget',
        ctaLabel:
          !hasBlocker('MISSING_QUOTA') && !hasBlocker('UNSUPPORTED') && d.target > 0
            ? 'แก้ไข'
            : 'ตั้งค่าโควตา',
      },
      {
        key: 'budget',
        title: 'งบประมาณโครงการ',
        detail: !hasBlocker('INSUFFICIENT_PROJECT_FUNDING')
          ? `ยอดพร้อมใช้ ${money(d.available)}`
          : `ยังขาดอีก ${money(shortfall)}`,
        status: !hasBlocker('INSUFFICIENT_PROJECT_FUNDING') ? 'done' : 'missing',
        stepTarget: 'budget',
        ctaLabel: !hasBlocker('INSUFFICIENT_PROJECT_FUNDING')
          ? 'ดูรายละเอียด'
          : 'เติมงบประมาณ',
      },
      {
        key: 'ai_screening',
        title: 'ตรวจความเสี่ยงเบื้องต้น',
        detail:
          !hasBlocker('MISSING_AI_ETHICS_SCREENING') && d.screened
            ? 'ผ่านการคัดกรองเบื้องต้นแล้ว'
            : 'ยังไม่ได้คัดกรองความเสี่ยงรุ่นนี้',
        status:
          !hasBlocker('MISSING_AI_ETHICS_SCREENING') && d.screened
            ? 'done'
            : 'missing',
        stepTarget: 'ethics',
        ctaLabel:
          !hasBlocker('MISSING_AI_ETHICS_SCREENING') && d.screened
            ? 'ดูสถานะ'
            : 'เริ่มคัดกรอง',
      },
    ];

    if (d.ethicsRequired || d.documents.length > 0 || hasEthicsBlocker) {
      const ethicsStatus: ReadinessStatus = !hasEthicsBlocker
        ? 'done'
        : d.projectStatus === 'DOCUMENT_REVIEW'
          ? 'pending'
          : 'missing';
      items.push({
        key: 'ethics_docs',
        title: 'เอกสารจริยธรรม (EC/IRB)',
        detail:
          ethicsStatus === 'done'
            ? 'เอกสารและผลอนุมัติครบถ้วน'
            : ethicsStatus === 'pending'
              ? 'รอผู้ตรวจจริยธรรมพิจารณา'
              : 'ยังขาดเอกสารหรือผลอนุมัติ',
        status: ethicsStatus,
        stepTarget: 'ethics',
        ctaLabel: ethicsStatus === 'missing' ? 'จัดการเอกสาร' : 'ดูสถานะ',
      });
    }

    const adminPending = d.projectStatus === 'ADMIN_REVIEW';
    const adminMissing = hasBlocker('ADMIN_REVIEW_REQUIRED') && !adminPending;
    const adminStatus: ReadinessStatus = adminPending
      ? 'pending'
      : adminMissing
        ? 'missing'
        : 'done';
    items.push({
      key: 'admin_approval',
      title: 'อนุมัติโครงการจากผู้ดูแล',
      detail:
        adminStatus === 'done'
          ? 'ผ่านการอนุมัติแล้ว'
          : adminStatus === 'pending'
            ? 'ส่งแล้ว · อยู่ระหว่างรอตรวจสอบ'
            : 'ยังไม่ได้ส่งโครงการให้ผู้ดูแลพิจารณา',
      status: adminStatus,
      stepTarget: 'ethics',
      ctaLabel: adminStatus === 'missing' ? 'ส่งตรวจโครงการ' : 'ดูสถานะ',
    });

    const handledCodes = new Set([
      'MISSING_QUESTIONS',
      'MISSING_CONSENT',
      'MISSING_QUOTA',
      'UNSUPPORTED',
      'MISSING_AI_ETHICS_SCREENING',
      'INSUFFICIENT_PROJECT_FUNDING',
      'ETHICS_REVIEW_MISSING_OR_NOT_APPROVED',
      'ETHICS_APPROVAL_EXPIRED',
      'DOCUMENTS',
      'ADMIN_REVIEW_REQUIRED',
      'IN_REVIEW',
    ]);
    for (const code of d.blockers) {
      if (handledCodes.has(code)) continue;
      const [text, targetStep] = issues[code] ?? [code, 'ethics'];
      items.push({
        key: `extra-${code}`,
        title: text,
        detail: 'ต้องดำเนินการก่อนเผยแพร่',
        status: 'missing',
        href: targetStep === 'edit' ? editor : undefined,
        stepTarget: targetStep === 'edit' ? undefined : targetStep,
        ctaLabel: 'ตรวจสอบ',
      });
    }

    return items;
  }, [d, editor, shortfall]);

  const doneCount = readinessItems.filter((i) => i.status === 'done').length;
  const totalChecks = readinessItems.length;
  const missingCount = readinessItems.filter((i) => i.status === 'missing').length;
  const pendingCount = readinessItems.filter((i) => i.status === 'pending').length;
  const readinessPct =
    totalChecks > 0 ? Math.round((doneCount / totalChecks) * 100) : 0;

  const post = async (
    path: string,
    body: unknown,
    headers?: Record<string, string>,
  ) =>
    (
      await apiRequest(base + path, {
        method: 'POST',
        body: JSON.stringify(body),
        headers,
      })
    ).ok;

  function clearAllTargeting() {
    setGenders([]);
    setRegions([]);
    setProvinces([]);
    setProvincePick('');
    setAgeMin('');
    setAgeMax('');
    setEducationLevels([]);
    setOccupations([]);
    setIncomeRanges([]);
    setInterests([]);
  }

  function addProvince(val: string) {
    if (!val) return;
    if (!provinces.includes(val)) {
      setProvinces((prev) => [...prev, val]);
    }
    setProvincePick('');
  }

  async function saveTargetingAndBudget(): Promise<boolean> {
    if (ageError || !cost || disabled || d.settingsFrozen) return false;
    return run(
      async () =>
        (
          await apiRequest(base + 'targeting', {
            method: 'PUT',
            body: JSON.stringify({
              versionId: d.versionId,
              updatedAt: d.updatedAt,
              rewardSatang: satang,
              criteria_json: currentCriteria,
              quotas: [
                { label: d.quotaLabel, target_count: count, criteria_json: {} },
              ],
            }),
          })
        ).ok,
      'บันทึกกลุ่มเป้าหมายและงบประมาณแล้ว',
    );
  }

  async function upload(file: File, type: string) {
    const extension = (
      {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'application/pdf': 'pdf',
      } as Record<string, string>
    )[file.type];
    if (!extension || !file.size || file.size > 10485760) return false;
    const result = await apiRequest<{
      uploadUrl: string;
      path: string;
      isMock: boolean;
    }>(base + 'ethics-docs/upload-url', {
      method: 'POST',
      body: JSON.stringify({
        mimeType: file.type,
        sizeBytes: file.size,
        extension,
      }),
    });
    if (!result.ok || result.data.isMock) return false;
    const url = new URL(result.data.uploadUrl);
    const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (
      !endpoint ||
      url.origin !== new URL(endpoint).origin ||
      !url.pathname.startsWith('/storage/v1/object/upload/sign/ethics-docs/')
    )
      return false;
    const form = new FormData();
    form.append('cacheControl', '3600');
    form.append('', file);
    if (
      !(
        await fetch(url, {
          method: 'PUT',
          body: form,
          credentials: 'omit',
          redirect: 'error',
        })
      ).ok
    )
      return false;
    return post('ethics-docs', {
      doc_type: type,
      approved_version_id: d.versionId,
      storage_path: result.data.path,
      mime_type: file.type,
      size_bytes: file.size,
    });
  }

  const readyForCheck =
    !blocked &&
    d.target > 0 &&
    d.questionCount > 0 &&
    !d.blockers.includes('MISSING_CONSENT');

  if (activeStep === 'metadata') {
    return null;
  }

  const frozenNotice = d.settingsFrozen && !d.locked && (
    <div className="cp-notice">
      ตั้งค่ารุ่นนี้ถูกล็อกหลังเริ่มตรวจ หากต้องการเปลี่ยนให้{' '}
      <a className="td-link" href={editor}>
        แก้และบันทึกร่างรุ่นใหม่
      </a>
    </div>
  );

  const readOnlyNotice = !d.sandbox && (
    <div className="cp-notice">ขณะนี้อยู่ในโหมดดูข้อมูลเท่านั้น</div>
  );

  // STEP 2: TARGET AUDIENCE
  if (activeStep === 'target') {
    const canSaveNow = !disabled && !d.settingsFrozen && criteriaChanged && Boolean(cost) && !ageError;

    return (
      <section className="cp-card cp-wiz-panel" id="target">
        <div className="cp-card-head cp-wiz-head">
          <div className="cp-wiz-title-group">
            <h2>กลุ่มเป้าหมาย</h2>
            <InfoTip
              label="หลักการจับคู่กลุ่มเป้าหมาย"
              title="วิธีจับคู่คุณสมบัติผู้ตอบ"
              text="หากไม่เลือกเงื่อนไขใด ระบบจะเปิดรับผู้ตอบอายุ 20 ปีขึ้นไปทุกคน หากเลือกหลายตัวเลือกในหัวข้อเดียวกัน ผู้ตอบตรงอย่างน้อย 1 ข้อก็ผ่าน แต่หากเลือกข้ามหัวข้อ ต้องตรงครบทุกหัวข้อ"
              align="start"
            />
          </div>
          <div className="cp-wiz-head-actions">
            <span
              className={
                totalSelectedGroups > 0
                  ? 'cp-pill cp-pill-info'
                  : 'cp-pill cp-pill-neutral'
              }
            >
              {totalSelectedGroups > 0
                ? `กำหนดแล้ว ${totalSelectedGroups} หมวด`
                : 'เปิดรับทุกกลุ่ม (อายุ 20 ปีขึ้นไป)'}
            </span>
            {!isFieldsetDisabled && totalSelectedGroups > 0 && (
              <button
                type="button"
                className="cp-btn-ghost"
                onClick={clearAllTargeting}
              >
                ล้างทั้งหมด
              </button>
            )}
          </div>
        </div>

        {readOnlyNotice}
        {frozenNotice}

        {!d.supported ? (
          <p className="cp-hint">โครงการนี้ใช้เงื่อนไขโควตาพิเศษ ระบบจะคงค่าเดิมไว้</p>
        ) : (
          <fieldset className="cp-wiz-accordions" disabled={isFieldsetDisabled}>
            <TargetAccordionCard
              title="พื้นฐานและพื้นที่อยู่อาศัย (อายุ, เพศ, ภูมิภาค, จังหวัด)"
              count={basicCount}
              open={openBasic}
              onToggle={() => setOpenBasic((prev) => !prev)}
            >
              {/* Age Range — compact paired inputs */}
              <div className="cp-target-group">
                <div className="cp-target-group-head">
                  <span className="cp-target-label cp-label-with-tip">
                    <span>ช่วงอายุ (ปี)</span>
                    <InfoTip
                      label="คำอธิบายช่วงอายุ"
                      title="ช่วงอายุผู้ตอบ"
                      text="ระบุอายุตั้งแต่ 20–99 ปี หรือเว้นว่างไว้หากไม่จำกัดช่วงอายุ"
                      align="start"
                    />
                  </span>
                </div>

                <div className="cp-age-row">
                  <div className="cp-field">
                    <label htmlFor="ps-age-min">ตั้งแต่</label>
                    <input
                      id="ps-age-min"
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="20"
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value)}
                    />
                  </div>
                  <span className="cp-age-sep" aria-hidden="true">–</span>
                  <div className="cp-field">
                    <label htmlFor="ps-age-max">ถึง</label>
                    <input
                      id="ps-age-max"
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="ไม่จำกัด"
                      value={ageMax}
                      onChange={(e) => setAgeMax(e.target.value)}
                    />
                  </div>
                </div>

                <div className="cp-chip-grid" role="group" aria-label="ช่วงอายุแนะนำ">
                  {AGE_PRESETS.map((preset) => {
                    const active = ageMin === preset.min && ageMax === preset.max;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        className="cp-choice-chip"
                        aria-pressed={active}
                        disabled={isFieldsetDisabled}
                        onClick={() => {
                          setAgeMin(preset.min);
                          setAgeMax(preset.max);
                        }}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                {ageError && (
                  <p className="cp-field-error" role="alert">
                    {ageError}
                  </p>
                )}
              </div>

              <MultiChipGroup
                legend="เพศ"
                options={GENDER_OPTIONS}
                selected={genders}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setGenders((prev) => toggleValue(prev, v))}
              />

              <MultiChipGroup
                legend="ภูมิภาค"
                options={REGION_OPTIONS}
                selected={regions}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setRegions((prev) => toggleValue(prev, v))}
              />

              <div className="cp-target-group">
                <div className="cp-target-group-head">
                  <label htmlFor="ps-province-add" className="cp-target-label">
                    จังหวัดเฉพาะเจาะจง
                  </label>
                  <span className="cp-hint">
                    {provinces.length === 0
                      ? 'ทุกจังหวัด'
                      : `เลือกไว้ ${provinces.length} จังหวัด`}
                  </span>
                </div>
                <div className="cp-field cp-province-select">
                  <select
                    id="ps-province-add"
                    value={provincePick}
                    onChange={(e) => addProvince(e.target.value)}
                  >
                    <option value="">เลือกเพิ่มจังหวัดเป้าหมาย…</option>
                    {PROVINCE_OPTIONS.filter(
                      (o) => !provinces.includes(o.value),
                    ).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                {provinces.length > 0 && (
                  <div className="cp-selected-tags">
                    {provinces.map((code) => {
                      const label =
                        PROVINCE_OPTIONS.find((o) => o.value === code)?.label ??
                        code;
                      return (
                        <span key={code} className="cp-selected-tag">
                          {label}
                          {!isFieldsetDisabled && (
                            <button
                              type="button"
                              aria-label={`นำจังหวัด${label}ออก`}
                              onClick={() =>
                                setProvinces((prev) =>
                                  prev.filter((p) => p !== code),
                                )
                              }
                            >
                              ×
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </TargetAccordionCard>

            <TargetAccordionCard
              title="การศึกษา อาชีพ และรายได้"
              count={socioCount}
              open={openSocio}
              onToggle={() => setOpenSocio((prev) => !prev)}
            >
              <MultiChipGroup
                legend="ระดับการศึกษา"
                options={EDUCATION_OPTIONS}
                selected={educationLevels}
                disabled={isFieldsetDisabled}
                onToggle={(v) =>
                  setEducationLevels((prev) => toggleValue(prev, v))
                }
              />

              <MultiChipGroup
                legend="อาชีพ"
                options={OCCUPATION_OPTIONS}
                selected={occupations}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setOccupations((prev) => toggleValue(prev, v))}
              />

              <MultiChipGroup
                legend="ช่วงรายได้ต่อเดือน"
                options={INCOME_RANGE_OPTIONS}
                selected={incomeRanges}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setIncomeRanges((prev) => toggleValue(prev, v))}
              />
            </TargetAccordionCard>

            <TargetAccordionCard
              title="ความสนใจและไลฟ์สไตล์"
              count={interestsCount}
              open={openInterests}
              onToggle={() => setOpenInterests((prev) => !prev)}
            >
              <MultiChipGroup
                legend="หัวข้อที่สนใจ"
                options={INTEREST_OPTIONS}
                selected={interests}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setInterests((prev) => toggleValue(prev, v))}
              />
            </TargetAccordionCard>
          </fieldset>
        )}

        <div className="cp-wiz-footer">
          <div className="cp-wiz-footer-left">
            <button
              type="button"
              className="cp-btn-secondary"
              onClick={() => goToStep('metadata')}
            >
              <span aria-hidden="true">←</span>
              <span>ข้อมูลโครงการ</span>
            </button>
          </div>
          <div className="cp-wiz-footer-right">
            {canSaveNow && (
              <button
                type="button"
                className="cp-btn-secondary"
                disabled={busy}
                onClick={() => void saveTargetingAndBudget()}
              >
                บันทึก
              </button>
            )}
            <button
              type="button"
              className="cp-btn-primary"
              disabled={busy || Boolean(ageError)}
              onClick={async () => {
                if (canSaveNow) {
                  const ok = await saveTargetingAndBudget();
                  if (ok) goToStep('budget', { preserveMessage: true });
                } else {
                  goToStep('budget');
                }
              }}
            >
              <span>
                {canSaveNow
                  ? 'บันทึกและถัดไป: โควตาและงบประมาณ'
                  : 'ถัดไป: โควตาและงบประมาณ'}
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // STEP 3: QUOTA & BUDGET
  if (activeStep === 'budget') {
    const canSave = !disabled && !d.settingsFrozen && dirty && Boolean(cost) && !ageError;
    const pricingBreakdown =
      satang !== null && /^\d+$/.test(target) && count >= 1 && count <= 100000
        ? calculateProjectPricingBreakdown({
            respondentRewardSatang: satang,
            quotaTarget: count,
            policy: {
              chargingEnabled: d.bps > 0 || Boolean(d.serviceFeeChargingEnabled),
              collectorFeeMode: d.bps > 0 ? 'percentage' : 'none',
              platformFeeBps: d.bps,
            },
          })
        : null;
    const pendingReadinessItems = readinessItems.filter((item) => item.status !== 'done');

    return (
      <section className="cp-card cp-wiz-panel" id="budget">
        <div className="cp-card-head cp-wiz-head">
          <div className="cp-wiz-title-group">
            <h2>โควตาและงบประมาณ</h2>
            <InfoTip
              label="คำอธิบายโควตาและงบประมาณ"
              title="การคำนวณและกันงบประมาณ"
              text="ระบบแยกงบรางวัลผู้ตอบออกจากค่าบริการแพลตฟอร์มอย่างชัดเจน ผู้ตอบได้รับรางวัลเต็มจำนวนตามที่กำหนด และระบบจะกันงบประมาณไว้เฉพาะเมื่อคุณกดเผยแพร่โครงการ"
              align="start"
            />
          </div>
          {dirty && !d.locked && !d.settingsFrozen && (
            <span className="cp-pill cp-pill-warning">ยังไม่บันทึก</span>
          )}
        </div>

        {readOnlyNotice}
        {frozenNotice}

        {ageError && (
          <div className="cp-notice cp-notice-error" role="alert">
            {ageError} —{' '}
            <button
              type="button"
              className="td-link"
              onClick={() => goToStep('target')}
            >
              กลับไปแก้ไขช่วงอายุ
            </button>
          </div>
        )}

        <fieldset className="cp-form-grid" disabled={isFieldsetDisabled}>
          <div className="cp-field">
            <label htmlFor="ps-target">จำนวนผู้ตอบเป้าหมาย (คน)</label>
            <input
              id="ps-target"
              inputMode="numeric"
              placeholder="เช่น 100"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </div>

          <div className="cp-field">
            <label htmlFor="ps-reward" className="cp-label-with-tip">
              <span>ค่าตอบแทนต่อคน (บาท)</span>
              <InfoTip
                label="คำอธิบายค่าตอบแทนต่อคน"
                title="ช่วงค่าตอบแทนที่รองรับ"
                text="ระบุได้ตั้งแต่ 0 ถึง 5,000 บาทต่อคน (ทศนิยมไม่เกิน 2 ตำแหน่ง) ค่าตอบแทนที่เหมาะกับความยาวแบบสอบถามจะช่วยให้ได้คำตอบครบโควตาเร็วขึ้น"
                align="start"
              />
            </label>
            <input
              id="ps-reward"
              inputMode="decimal"
              placeholder="0.00"
              value={reward}
              onChange={(e) => setReward(e.target.value)}
            />
          </div>
        </fieldset>

        {/* Clean Budget Ledger — Transparent Price Components & Net Total */}
        <div className="cp-budget-sheet" aria-live="polite">
          {pricingBreakdown ? (
            <>
              <dl className="cp-budget-ledger">
                <div>
                  <dt>
                    งบรางวัลผู้ตอบ — 100% เพื่อผู้ตอบ ({count.toLocaleString('th-TH')} คน ×{' '}
                    {money(pricingBreakdown.respondentRewardPerResponseSatang)})
                  </dt>
                  <dd>{money(pricingBreakdown.totalRespondentRewardSatang)}</dd>
                </div>
                <div>
                  <dt className="cp-label-with-tip">
                    <span>
                      ค่าบริการแพลตฟอร์ม — แยกจากงบรางวัล ({pricingBreakdown.platformFeeBps / 100}%)
                    </span>
                    <InfoTip
                      label="คำอธิบายค่าบริการแพลตฟอร์ม"
                      title="ค่าบริการแพลตฟอร์มแยกจากงบรางวัล"
                      text={
                        pricingBreakdown.platformFeeBps > 0
                          ? `คำนวณ ${pricingBreakdown.platformFeeBps / 100}% ต่อคำตอบ (${money(pricingBreakdown.platformFeePerResponseSatang)}/คน) แยกจากงบรางวัล ไม่หักจากยอดที่ผู้ตอบได้รับ`
                          : 'ค่าบริการแพลตฟอร์มแยกจากงบรางวัล ปัจจุบันอัตราอยู่ที่ 0% (0.00 บาท/คน) และไม่หักจากรางวัลผู้ตอบ'
                      }
                      align="start"
                    />
                  </dt>
                  <dd>{money(pricingBreakdown.totalPlatformFeeSatang)}</dd>
                </div>
                <div>
                  <dt>ยอดสุทธิที่ผู้ตอบได้รับต่อคน (ไม่หักจากรางวัล)</dt>
                  <dd>{money(pricingBreakdown.respondentNetPerResponseSatang)}</dd>
                </div>
              </dl>

              <div className="cp-budget-total-row">
                <span>ยอดรวมสุทธิที่ต้องกันงบก่อนเผยแพร่</span>
                <strong className="cp-calc-total">
                  {money(pricingBreakdown.collectorNetTotalSatang)}
                </strong>
              </div>
            </>
          ) : (
            <p className="cp-hint" style={{ margin: 0 }}>
              กรอกจำนวนผู้ตอบ (1–100,000 คน) และค่าตอบแทน (0–5,000 บาท) เพื่อคำนวณงบประมาณ
            </p>
          )}

          <div className="cp-budget-wallet-row">
            <div className="cp-budget-wallet-meta">
              <span>
                ยอดพร้อมใช้ <strong>{money(d.available)}</strong>
                {d.reserved > 0 ? ` · กันไว้แล้ว ${money(d.reserved)}` : ''}
              </span>
              {!dirty && d.target > 0 && (
                <span
                  className={`cp-pill ${
                    shortfall > 0 ? 'cp-pill-danger' : 'cp-pill-success'
                  }`}
                >
                  {shortfall > 0 ? `ยังขาด ${money(shortfall)}` : 'งบประมาณเพียงพอ'}
                </span>
              )}
              <a href="/refund" className="td-link" style={{ fontSize: 13 }}>
                อ่านนโยบายการคืนเงิน
              </a>
            </div>

            {!dirty && !d.locked && shortfall > 0 && (
              <button
                type="button"
                className="cp-btn-primary"
                disabled={blocked}
                onClick={() =>
                  void run(
                    () =>
                      post(
                        'topup',
                        { amount_satang: amount },
                        {
                          'Idempotency-Key': [
                            d.versionId,
                            d.available,
                            d.required,
                          ].join('-'),
                        },
                      ),
                    'เติมงบประมาณแล้ว',
                  )
                }
              >
                เติมงบประมาณ {money(amount)}
              </button>
            )}
          </div>
        </div>

        {/* Preserved Pre-Publish Checklist Summary inside Step 3 */}
        {!published && pendingReadinessItems.length > 0 && (
          <div className="cp-budget-blockers" aria-label="รายการที่ต้องดำเนินการก่อนเผยแพร่">
            <div className="cp-budget-blockers-head">
              <strong>
                สิ่งที่ต้องดำเนินการก่อนเผยแพร่ ({pendingReadinessItems.length} รายการ)
              </strong>
              <button
                type="button"
                className="cp-summary-edit-link"
                onClick={() => goToStep('summary')}
              >
                ดูรายการทั้งหมด
              </button>
            </div>
            <ul className="cp-budget-blockers-list">
              {pendingReadinessItems.map((item) => (
                <li key={item.key} className="cp-budget-blocker-row">
                  <span>
                    <span
                      className={`cp-ready-badge cp-ready-badge-${item.status}`}
                    >
                      {item.status === 'pending' ? 'รอตรวจ' : 'ยังไม่ครบ'}
                    </span>{' '}
                    <strong>{item.title}</strong> — {item.detail}
                  </span>
                  {item.stepTarget && item.stepTarget !== 'budget' ? (
                    <button
                      type="button"
                      className="cp-summary-edit-link"
                      onClick={() => goToStep(item.stepTarget!)}
                    >
                      {item.ctaLabel} →
                    </button>
                  ) : item.href ? (
                    <a href={item.href} className="cp-summary-edit-link">
                      {item.ctaLabel} →
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="cp-wiz-footer">
          <div className="cp-wiz-footer-left">
            <button
              type="button"
              className="cp-btn-secondary"
              onClick={() => goToStep('target')}
            >
              <span aria-hidden="true">←</span>
              <span>กลุ่มเป้าหมาย</span>
            </button>
          </div>
          <div className="cp-wiz-footer-right">
            {canSave && (
              <button
                type="button"
                className="cp-btn-secondary"
                disabled={busy}
                onClick={() => void saveTargetingAndBudget()}
              >
                บันทึก
              </button>
            )}
            <button
              type="button"
              className="cp-btn-primary"
              disabled={busy || (dirty && (!cost || Boolean(ageError)))}
              onClick={async () => {
                if (canSave) {
                  const ok = await saveTargetingAndBudget();
                  if (ok) goToStep('ethics', { preserveMessage: true });
                } else {
                  goToStep('ethics');
                }
              }}
            >
              <span>
                {canSave
                  ? 'บันทึกและถัดไป: จริยธรรมและตรวจ'
                  : 'ถัดไป: จริยธรรมและตรวจ'}
              </span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // STEP 4: ETHICS & REVIEW
  if (activeStep === 'ethics') {
    const adminPending = d.projectStatus === 'ADMIN_REVIEW';
    const docReviewPending = d.projectStatus === 'DOCUMENT_REVIEW';
    const adminDone =
      !d.blockers.includes('ADMIN_REVIEW_REQUIRED') && !adminPending;

    return (
      <section className="cp-card cp-wiz-panel" id="ethics">
        <div className="cp-card-head cp-wiz-head">
          <div className="cp-wiz-title-group">
            <h2>จริยธรรมและการตรวจสอบ</h2>
            <InfoTip
              label="ขั้นตอนการตรวจสอบโครงการ"
              title="ลำดับการตรวจสอบก่อนเผยแพร่"
              text="1) บันทึกคำถาม ความยินยอม และโควตาให้ครบ 2) กดตรวจความเสี่ยงเบื้องต้น 3) แนบเอกสาร EC/IRB (ถ้าหมวดหมู่บังคับ) 4) ส่งให้ผู้ดูแลอนุมัติโครงการ"
              align="start"
            />
          </div>
          <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
        </div>

        {dirty && !d.locked && (
          <div className="cp-notice">
            มีการแก้ไขกลุ่มเป้าหมายหรือโควตาที่ยังไม่บันทึก —{' '}
            <button
              type="button"
              className="td-link"
              onClick={() => goToStep('budget')}
            >
              กลับไปบันทึกก่อนเริ่มตรวจ
            </button>
          </div>
        )}

        <div className="cp-check-stack">
          {/* 4.1 Automated Risk Screening */}
          <div
            className={`cp-check-card ${
              d.screened ? 'cp-check-card-done' : ''
            }`}
          >
            <div className="cp-check-card-main">
              <div className="cp-check-card-title-row">
                <strong>1. ตรวจความเสี่ยงเบื้องต้น</strong>
                <InfoTip
                  label="คำอธิบายการตรวจความเสี่ยงเบื้องต้น"
                  title="การคัดกรองเบื้องต้น"
                  text="ระบบช่วยประเมินความเหมาะสมของเนื้อหาและคำชี้แจงเบื้องต้นก่อนส่งให้ผู้ตรวจพิจารณาจริง"
                  align="start"
                />
                <span
                  className={`cp-pill ${
                    d.screened ? 'cp-pill-success' : 'cp-pill-neutral'
                  }`}
                >
                  {d.screened ? 'ผ่านแล้ว' : 'ยังไม่ตรวจ'}
                </span>
              </div>
              {!d.screened && !readyForCheck && (
                <p className="cp-hint" style={{ margin: 0 }}>
                  ต้องมีคำถาม ข้อความความยินยอม และบันทึกโควตาให้ครบก่อนจึงจะเริ่มตรวจได้
                </p>
              )}
            </div>

            {!d.screened && (
              <button
                type="button"
                className="cp-btn-primary"
                disabled={!readyForCheck}
                onClick={() =>
                  void run(
                    () =>
                      post('ai-review', {
                        versionId: d.versionId,
                        reviewType: 'ethics',
                      }),
                    'คัดกรองความเสี่ยงเบื้องต้นเรียบร้อยแล้ว',
                  )
                }
              >
                ตรวจความเสี่ยงเบื้องต้น
              </button>
            )}
          </div>

          {/* 4.2 EC/IRB Ethics Documents */}
          <div
            className={`cp-check-card ${
              !d.ethicsRequired && d.documents.length === 0
                ? 'cp-check-card-done'
                : ''
            }`}
          >
            <div className="cp-check-card-main" style={{ width: '100%' }}>
              <div className="cp-check-card-title-row">
                <strong>2. เอกสารจริยธรรม (EC/IRB)</strong>
                <InfoTip
                  label="คำอธิบายเอกสาร EC/IRB"
                  title="เอกสารรับรองจริยธรรมการวิจัย"
                  text={
                    d.ethicsRequired
                      ? 'หมวดหมู่โครงการนี้ต้องแนบเอกสารจริยธรรมประกอบการพิจารณา รองรับไฟล์ PDF, PNG หรือ JPEG ขนาดไม่เกิน 10 MB'
                      : 'หมวดหมู่โครงการทั่วไปความเสี่ยงต่ำไม่บังคับการอนุมัติเอกสาร EC/IRB'
                  }
                  align="start"
                />
                <span
                  className={`cp-pill ${
                    !d.ethicsRequired && d.documents.length === 0
                      ? 'cp-pill-success'
                      : docReviewPending
                        ? 'cp-pill-warning'
                        : 'cp-pill-info'
                  }`}
                >
                  {!d.ethicsRequired && d.documents.length === 0
                    ? 'ไม่บังคับสำหรับหมวดนี้'
                    : docReviewPending
                      ? 'รอผู้ตรวจเอกสาร'
                      : 'ต้องแนบเอกสาร'}
                </span>
              </div>

              {d.documents.length > 0 && (
                <div className="cp-doc-list">
                  {d.documents.map((doc) => (
                    <div className="cp-doc-item" key={doc.type}>
                      <div className="cp-doc-item-head">
                        <strong>{documentNames[doc.type] ?? doc.type}</strong>
                        <span
                          className={`cp-pill ${
                            doc.status === 'VERIFIED'
                              ? 'cp-pill-success'
                              : doc.status === 'UPLOADED'
                                ? 'cp-pill-warning'
                                : 'cp-pill-neutral'
                          }`}
                        >
                          {docStatus[doc.status] ?? doc.status}
                        </span>
                      </div>
                      {d.storageReady &&
                        !['VERIFIED', 'UPLOADED'].includes(doc.status) && (
                          <label className="cp-field">
                            <span className="sr-only">
                              แนบเอกสาร {documentNames[doc.type] ?? doc.type}
                            </span>
                            <input
                              className="w-full min-w-0"
                              type="file"
                              disabled={!readyForCheck}
                              accept="application/pdf,image/jpeg,image/png"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file)
                                  void run(
                                    () => upload(file, doc.type),
                                    'แนบเอกสารแล้ว รอผู้ตรวจพิจารณา',
                                  );
                                e.target.value = '';
                              }}
                            />
                          </label>
                        )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4.3 Admin Approval */}
          <div
            id="approval"
            className={`cp-check-card ${
              adminDone ? 'cp-check-card-done' : ''
            }`}
          >
            <div className="cp-check-card-main">
              <div className="cp-check-card-title-row">
                <strong>3. การอนุมัติโดยผู้ดูแลระบบ</strong>
                <InfoTip
                  label="คำอธิบายการอนุมัติโครงการ"
                  title="การส่งโครงการเพื่ออนุมัติ"
                  text="ผู้ดูแลระบบจะตรวจสอบความครบถ้วนของคำถามและเงื่อนไขก่อนเปิดให้กดเผยแพร่"
                  align="start"
                />
                <span
                  className={`cp-pill ${
                    adminDone
                      ? 'cp-pill-success'
                      : adminPending || docReviewPending
                        ? 'cp-pill-warning'
                        : 'cp-pill-neutral'
                  }`}
                >
                  {adminDone
                    ? 'อนุมัติแล้ว'
                    : adminPending
                      ? 'รอผู้ดูแลตรวจสอบ'
                      : docReviewPending
                        ? 'รอผู้ตรวจเอกสาร'
                        : 'ยังไม่ส่งตรวจ'}
                </span>
              </div>
            </div>

            {d.canSubmit && (
              <button
                type="button"
                className="cp-btn-primary"
                disabled={blocked}
                onClick={() =>
                  void run(
                    () => post('publish', { ...snapshot, action: 'review' }),
                    'ส่งให้ผู้ตรวจพิจารณาแล้ว',
                  )
                }
              >
                ส่งให้ผู้ตรวจพิจารณา
              </button>
            )}
          </div>
        </div>

        <div className="cp-wiz-footer">
          <div className="cp-wiz-footer-left">
            <button
              type="button"
              className="cp-btn-secondary"
              onClick={() => goToStep('budget')}
            >
              <span aria-hidden="true">←</span>
              <span>โควตาและงบประมาณ</span>
            </button>
          </div>
          <div className="cp-wiz-footer-right">
            <button
              type="button"
              className="cp-btn-primary"
              onClick={() => goToStep('summary')}
            >
              <span>ถัดไป: สรุปและเผยแพร่</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // STEP 5: FULL SUMMARY & PUBLISH
  return (
    <section className="cp-card cp-wiz-panel" id="summary">
      <div className="cp-card-head cp-wiz-head">
        <div>
          <div className="cp-wiz-title-group">
            <h2>{published ? 'โครงการเผยแพร่แล้ว' : 'สรุปทั้งหมดก่อนเผยแพร่'}</h2>
            {!published && (
              <InfoTip
                label="คำอธิบายหน้าสรุปก่อนเผยแพร่"
                title="ตรวจสอบก่อนเปิดรับคำตอบ"
                text="ตรวจสอบข้อมูลโครงการ กลุ่มเป้าหมาย งบประมาณ และรายการที่ต้องดำเนินการให้ครบถ้วน กดที่รายการสีแดงเพื่อกระโดดไปแก้ไขขั้นนั้นได้ทันที"
                align="start"
              />
            )}
          </div>
          <p>
            รุ่น {d.versionNumber} · {d.questionCount} ข้อ · ประมาณ {d.minutes} นาที
            {published
              ? ` · ตอบครบแล้ว ${d.completed.toLocaleString()} / ${d.target.toLocaleString()} คน`
              : ''}
          </p>
        </div>
        {!published ? (
          <span
            className={`cp-pill ${
              d.blockers.length === 0
                ? 'cp-pill-success'
                : missingCount > 0
                  ? 'cp-pill-danger'
                  : 'cp-pill-warning'
            }`}
          >
            {d.blockers.length === 0
              ? `พร้อมเผยแพร่ (${doneCount}/${totalChecks})`
              : `ผ่านแล้ว ${doneCount} / ${totalChecks}`}
          </span>
        ) : (
          <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
        )}
      </div>

      {!published && (
        <div className="cp-ready-progress">
          <div className="cp-bar-track" aria-hidden="true">
            <div
              className={`cp-bar-fill ${
                d.blockers.length === 0 ? 'cp-bar-fill-mint' : ''
              }`}
              style={{
                transform: `scaleX(${Math.min(1, Math.max(0, readinessPct / 100))})`,
              }}
            />
          </div>
          <div className="cp-ready-progress-meta">
            <span>
              ผ่านแล้ว <strong>{doneCount}</strong> ข้อ
              {missingCount > 0 && (
                <>
                  {' '}· ยังไม่ครบ{' '}
                  <strong className="cp-text-danger">{missingCount}</strong> ข้อ
                </>
              )}
              {pendingCount > 0 && (
                <>
                  {' '}· รอตรวจ{' '}
                  <strong className="cp-text-warn">{pendingCount}</strong> ข้อ
                </>
              )}
            </span>
            <span>{readinessPct}%</span>
          </div>
        </div>
      )}

      {dirty && (
        <div className="cp-notice">
          มีการแก้ไขกลุ่มเป้าหมายหรือโควตาที่ยังไม่บันทึก —{' '}
          <button
            type="button"
            className="td-link"
            onClick={() => goToStep('budget')}
          >
            กลับไปบันทึกเพื่ออัปเดตสรุปนี้
          </button>
        </div>
      )}

      {/* 1. Compact Project Metadata Summary */}
      <div className="cp-summary-card">
        <div className="cp-summary-card-head">
          <h3>ข้อมูลโครงการ</h3>
          {!d.locked && (
            <button
              type="button"
              className="cp-summary-edit-link"
              onClick={() => goToStep('metadata')}
            >
              แก้ไข
            </button>
          )}
        </div>
        <dl className="cp-summary-meta-grid">
          <div>
            <dt>ชื่อโครงการ</dt>
            <dd>{project.title}</dd>
          </div>
          <div>
            <dt>หมวดหมู่</dt>
            <dd>{categoryLabel(project.category)}</dd>
          </div>
          <div>
            <dt>บทบาทผู้เก็บข้อมูล</dt>
            <dd>{researcherTypeLabel(project.researcher_type)}</dd>
          </div>
          {project.institution_name && (
            <div>
              <dt>หน่วยงาน / สถาบัน</dt>
              <dd>{project.institution_name}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* 2. Target Audience + 3. Budget Summary Grid */}
      <div className="cp-summary-grid">
        <div className="cp-summary-card">
          <div className="cp-summary-card-head">
            <h3>กลุ่มเป้าหมาย</h3>
            {!d.locked && !d.settingsFrozen && (
              <button
                type="button"
                className="cp-summary-edit-link"
                onClick={() => goToStep('target')}
              >
                แก้ไข
              </button>
            )}
          </div>

          {!d.supported ? (
            <p className="cp-hint" style={{ margin: 0 }}>
              เงื่อนไขเฉพาะโครงการ
            </p>
          ) : savedSummaryGroups.length === 0 ? (
            <div className="cp-target-summary-empty">
              เปิดรับผู้ตอบทุกกลุ่มที่มีอายุ 20 ปีขึ้นไป
            </div>
          ) : (
            <dl className="cp-target-summary-list">
              {savedSummaryGroups.map((group) => (
                <div className="cp-target-summary-row" key={group.key}>
                  <dt>{group.label}</dt>
                  <dd>
                    {group.values.map((val) => (
                      <span className="cp-target-summary-chip" key={val}>
                        {val}
                      </span>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="cp-summary-card">
          <div className="cp-summary-card-head">
            <h3>โควตาและงบประมาณ</h3>
            {!d.locked && (
              <button
                type="button"
                className="cp-summary-edit-link"
                onClick={() => goToStep('budget')}
              >
                จัดการงบประมาณ
              </button>
            )}
          </div>

          <div className="cp-budget-hero">
            <span className="cp-budget-total">{money(d.required)}</span>
            {shortfall > 0 ? (
              <span className="cp-pill cp-pill-danger">
                ยังขาด {money(shortfall)}
              </span>
            ) : (
              <span className="cp-pill cp-pill-success">งบประมาณเพียงพอ</span>
            )}
          </div>

          <dl className="cp-budget-rows">
            <div>
              <dt>จำนวนผู้ตอบเป้าหมาย</dt>
              <dd>{d.target.toLocaleString('th-TH')} คน</dd>
            </div>
            <div>
              <dt>งบรางวัลผู้ตอบรวม (100% เพื่อผู้ตอบ)</dt>
              <dd>
                {money(d.reward * d.target)} ({money(d.reward)} / คน)
              </dd>
            </div>
            <div>
              <dt>ค่าบริการแพลตฟอร์มแยกจากงบรางวัล ({d.bps / 100}%)</dt>
              <dd>
                {money(d.fee * d.target)} ({money(d.fee)} / คน)
              </dd>
            </div>
            <div>
              <dt>ยอดสุทธิที่ผู้ตอบได้รับต่อคน</dt>
              <dd>{money(d.reward)}</dd>
            </div>
            <div>
              <dt>ยอดรวมสุทธิที่ต้องกันงบ</dt>
              <dd>
                <strong>{money(d.required)}</strong>
              </dd>
            </div>
            <div>
              <dt>ยอดพร้อมใช้ในโครงการ</dt>
              <dd>{money(d.available)}</dd>
            </div>
          </dl>
        </div>
      </div>

      {/* 4. Interactive Readiness Checklist */}
      {!published && (
        <>
          <div className="space-y-3">
            <div className="cp-ready-list-head">
              <h3>ความพร้อมก่อนเผยแพร่</h3>
            </div>

            <ul className="cp-ready-list">
              {readinessItems.map((item) => {
                const content = (
                  <>
                    <span className="cp-ready-icon" aria-hidden="true">
                      {item.status === 'done' ? (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : item.status === 'pending' ? (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="12" cy="12" r="9" />
                          <polyline points="12 7 12 12 15 14" />
                        </svg>
                      ) : (
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <line x1="12" y1="8" x2="12" y2="13" />
                          <circle cx="12" cy="17" r="0.6" fill="currentColor" />
                        </svg>
                      )}
                    </span>

                    <span className="cp-ready-body">
                      <span className="cp-ready-title-row">
                        <strong className="cp-ready-title">{item.title}</strong>
                        <span
                          className={`cp-ready-badge cp-ready-badge-${item.status}`}
                        >
                          {item.status === 'done'
                            ? 'ผ่านแล้ว'
                            : item.status === 'pending'
                              ? 'รอตรวจ'
                              : 'ยังไม่ครบ'}
                        </span>
                      </span>
                      <span className="cp-ready-detail">{item.detail}</span>
                    </span>

                    <span className="cp-ready-cta">
                      <span>{item.ctaLabel}</span>
                      <span aria-hidden="true">→</span>
                    </span>
                  </>
                );

                return (
                  <li key={item.key}>
                    {item.stepTarget ? (
                      <button
                        type="button"
                        className={`cp-ready-item cp-ready-item-${item.status}`}
                        onClick={() => goToStep(item.stepTarget!)}
                      >
                        {content}
                      </button>
                    ) : (
                      <a
                        href={item.href ?? editor}
                        className={`cp-ready-item cp-ready-item-${item.status}`}
                      >
                        {content}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {d.blockers.length === 0 && (
            <div className="cp-notice cp-notice-success">
              เงื่อนไขครบถ้วนแล้ว ยืนยันด้านล่างเพื่อเปิดรับคำตอบได้ทันที
            </div>
          )}

          <div className="cp-publish-bar">
            <label className="cp-publish-confirm">
              <input
                type="checkbox"
                disabled={blocked || !!d.blockers.length}
                checked={confirm}
                onChange={(e) => setConfirm(e.target.checked)}
              />
              <span>
                ตรวจข้อมูล งบประมาณ และ{' '}
                <a href="/refund" className="td-link">
                  นโยบายการคืนเงิน
                </a>{' '}
                เรียบร้อยแล้ว
              </span>
              <InfoTip
                label="เงื่อนไขเมื่อกดเผยแพร่"
                title="สิ่งที่เกิดขึ้นเมื่อเผยแพร่"
                text="ระบบจะกันงบประมาณตามโควตาที่ตั้งไว้ ล็อกคำถามรุ่นนี้ และเปิดแสดงแบบสอบถามให้กลุ่มเป้าหมายเริ่มตอบทันที"
                align="start"
              />
            </label>

            <button
              type="button"
              className="cp-btn-primary"
              disabled={blocked || !!d.blockers.length || !confirm}
              onClick={() =>
                void run(
                  () => post('publish', { ...snapshot, action: 'publish' }),
                  publishedMessage,
                )
              }
            >
              เผยแพร่โครงการ
            </button>
          </div>
        </>
      )}

      <div className="cp-wiz-footer">
        <div className="cp-wiz-footer-left">
          <button
            type="button"
            className="cp-btn-secondary"
            onClick={() => goToStep('ethics')}
          >
            <span aria-hidden="true">←</span>
            <span>จริยธรรมและตรวจ</span>
          </button>
        </div>
        <div className="cp-wiz-footer-right" />
      </div>
    </section>
  );
}
