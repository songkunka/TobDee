'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import React, { useEffect, useMemo, useState } from 'react';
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
import { calculateResponseCostSatang } from '@/modules/config/pricing';
import {
  type Publication,
  satangFromInput,
  documentNames,
} from '@/modules/surveys/publication';
import {
  normalizeTargetCriteria,
  summarizeTargetCriteria,
  summarizeTargetCriteriaGroups,
  type TargetCriteria,
} from '@/modules/surveys/targeting';
import { projectStatusMeta } from './collector-meta';
import { InfoTip } from '@/components/ui/InfoTip';
import './collector-pages.css';

const issues: Record<string, [string, string]> = {
  MISSING_QUESTIONS: ['เพิ่มคำถามอย่างน้อย 1 ข้อ', 'edit'],
  MISSING_CONSENT: ['เขียนคำชี้แจงและขอความยินยอม', 'edit'],
  MISSING_QUOTA: ['กำหนดจำนวนผู้ตอบ', 'target'],
  MISSING_AI_ETHICS_SCREENING: ['ตรวจความเสี่ยงเบื้องต้น', 'ethics'],
  CATEGORY_BLOCKED_IN_MVP: ['ยังไม่รองรับโครงการประเภทนี้', 'metadata'],
  ETHICS_REVIEW_MISSING_OR_NOT_APPROVED: ['ต้องได้รับอนุมัติจริยธรรมจากผู้ตรวจ', 'ethics'],
  ETHICS_APPROVAL_EXPIRED: ['ผลอนุมัติหมดอายุ ต้องตรวจใหม่', 'ethics'],
  DOCUMENTS: ['ตรวจเอกสารที่ขาดหรือรอยืนยัน', 'ethics'],
  ADMIN_REVIEW_REQUIRED: ['ต้องได้รับอนุมัติจากผู้ดูแล', 'approval'],
  INSUFFICIENT_PROJECT_FUNDING: ['งบประมาณยังไม่พอ', 'budget'],
  UNSUPPORTED: ['ตรวจเงื่อนไขเดิมที่ยังไม่รองรับ', 'target'],
  IN_REVIEW: ['รอผู้ตรวจดำเนินการ', 'approval'],
  LOCKED: ['สถานะนี้ยังเผยแพร่ซ้ำไม่ได้', 'target'],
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
  { label: '18–24 ปี', min: '18', max: '24' },
  { label: '25–34 ปี', min: '25', max: '34' },
  { label: '35–49 ปี', min: '35', max: '49' },
  { label: '50 ปีขึ้นไป', min: '50', max: '' },
];

const publishedMessage = 'เผยแพร่โครงการแล้ว';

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
  if (num < 18 || num > 99) return 'invalid';
  return num;
}

export function ProjectSetup({ projectId }: { projectId: string }) {
  const base = '/api/v1/my-surveys/' + projectId + '/';
  const [data, setData] = useState<Publication>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let current = true;
    apiRequest<Publication>(base + 'publish').then((result) => {
      if (!current) return;
      if (result.ok) setData(result.data);
      else setError('โหลดข้อมูลไม่ได้ ตรวจสิทธิ์เจ้าของและการเชื่อมต่อ แล้วลองอีกครั้ง');
      setBusy(false);
    });
    return () => {
      current = false;
    };
  }, [base, reload]);

  function refresh() {
    setBusy(true);
    setError('');
    setReload((n) => n + 1);
  }

  async function run(task: () => Promise<boolean>, success: string) {
    if (busy || !data?.sandbox || data.locked) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if (await task()) {
        setMessage(success);
        refresh();
        return;
      }
    } catch {
      /* Do not expose storage or server internals */
    }
    setError('ทำรายการไม่สำเร็จ กรุณาตรวจสถานะล่าสุดแล้วลองใหม่อีกครั้ง');
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="cp-anchor-nav" aria-label="ตั้งค่าโครงการ">
          <a href="#metadata">1. ข้อมูลโครงการ</a>
          <a href="#target">2. กลุ่มเป้าหมายและงบประมาณ</a>
          <a href="#ethics">3. จริยธรรมและการตรวจ</a>
          <a href="#summary">4. ตรวจความพร้อมและเผยแพร่</a>
        </nav>
        <button
          type="button"
          className="cp-btn-secondary"
          disabled={busy}
          onClick={refresh}
        >
          ตรวจสถานะล่าสุด
        </button>
      </div>

      {(busy || (!data && !error) || message) && (
        <div
          role="status"
          className={message ? 'cp-notice cp-notice-success' : 'cp-notice'}
        >
          {busy || (!data && !error) ? 'กำลังตรวจสอบสถานะล่าสุด…' : message}
          {!busy && !error && message === publishedMessage && data?.versionPublished && (
            <DeeDee pose="news" placement="inline" />
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="cp-notice cp-notice-error">
          {error}
        </div>
      )}

      {data && (
        <Settings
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
          d={data}
          base={base}
          editor={'/my-surveys/' + projectId + '/edit'}
          busy={busy}
          run={run}
        />
      )}
    </div>
  );
}

function MultiChipGroup({
  legend,
  hint,
  options,
  selected,
  disabled,
  onToggle,
}: {
  legend: string;
  hint?: string;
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
          {selected.length === 0 ? hint ?? 'ไม่จำกัด (รับทุกกลุ่ม)' : `เลือกไว้ ${selected.length} รายการ`}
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

function Settings({
  d,
  base,
  editor,
  busy,
  run,
}: {
  d: Publication;
  base: string;
  editor: string;
  busy: boolean;
  run: (task: () => Promise<boolean>, success: string) => void;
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

  const parsedAgeMin = parseOptionalAge(ageMin);
  const parsedAgeMax = parseOptionalAge(ageMax);
  const ageError =
    parsedAgeMin === 'invalid' || parsedAgeMax === 'invalid'
      ? 'ช่วงอายุต้องเป็นตัวเลขระหว่าง 18 ถึง 99 ปี'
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
  const dirty = count !== d.target || satang !== d.reward || criteriaChanged;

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

  const liveSummaryChips = useMemo(
    () => summarizeTargetCriteria(currentCriteria),
    [currentCriteria],
  );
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
    href: string;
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
        title: 'ออกแบบคำถามในแบบสอบถาม',
        detail:
          !hasBlocker('MISSING_QUESTIONS') && d.questionCount > 0
            ? `มีคำถามแล้ว ${d.questionCount} ข้อ (ประมาณ ${d.minutes} นาที)`
            : 'ยังไม่มีคำถามในแบบสอบถาม ต้องเพิ่มอย่างน้อย 1 ข้อ',
        status:
          !hasBlocker('MISSING_QUESTIONS') && d.questionCount > 0
            ? 'done'
            : 'missing',
        href: editor,
        ctaLabel:
          !hasBlocker('MISSING_QUESTIONS') && d.questionCount > 0
            ? 'แก้ไขคำถาม'
            : 'ไปเพิ่มคำถาม',
      },
      {
        key: 'consent',
        title: 'คำชี้แจงและขอความยินยอมผู้ตอบ',
        detail: !hasBlocker('MISSING_CONSENT')
          ? 'ตั้งค่าข้อความขอความยินยอมเรียบร้อยแล้ว'
          : 'ยังไม่ได้ระบุข้อความคำชี้แจงและขอความยินยอม',
        status: !hasBlocker('MISSING_CONSENT') ? 'done' : 'missing',
        href: editor,
        ctaLabel: !hasBlocker('MISSING_CONSENT')
          ? 'ดูข้อความ'
          : 'ไปตั้งค่าความยินยอม',
      },
      {
        key: 'quota',
        title: 'กลุ่มเป้าหมายและจำนวนผู้ตอบ (โควตา)',
        detail:
          !hasBlocker('MISSING_QUOTA') && !hasBlocker('UNSUPPORTED') && d.target > 0
            ? `เป้าหมาย ${d.target.toLocaleString()} คน · รางวัล ${money(d.reward)}/คน`
            : 'ยังไม่ได้กำหนดจำนวนผู้ตอบหรือเงื่อนไขยังไม่รองรับ',
        status:
          !hasBlocker('MISSING_QUOTA') && !hasBlocker('UNSUPPORTED') && d.target > 0
            ? 'done'
            : 'missing',
        href: '#target',
        ctaLabel:
          !hasBlocker('MISSING_QUOTA') && !hasBlocker('UNSUPPORTED') && d.target > 0
            ? 'แก้ไขโควตา'
            : 'ไปตั้งค่าโควตา',
      },
      {
        key: 'ai_screening',
        title: 'ตรวจความเสี่ยงเบื้องต้น',
        detail:
          !hasBlocker('MISSING_AI_ETHICS_SCREENING') && d.screened
            ? 'ผ่านการคัดกรองเบื้องต้นสำหรับรุ่นนี้แล้ว'
            : 'ยังไม่ได้กดตรวจความเสี่ยงเบื้องต้นสำหรับรุ่นนี้',
        status:
          !hasBlocker('MISSING_AI_ETHICS_SCREENING') && d.screened
            ? 'done'
            : 'missing',
        href: '#ethics',
        ctaLabel:
          !hasBlocker('MISSING_AI_ETHICS_SCREENING') && d.screened
            ? 'ดูผลคัดกรอง'
            : 'ไปตรวจความเสี่ยง',
      },
      {
        key: 'budget',
        title: 'งบประมาณโครงการพร้อมกันยอด',
        detail: !hasBlocker('INSUFFICIENT_PROJECT_FUNDING')
          ? `ยอดพร้อมใช้ ${money(d.available)} (เพียงพอสำหรับ ${money(d.required)})`
          : `ยอดพร้อมใช้ ${money(d.available)} · ยังขาดอีก ${money(shortfall)}`,
        status: !hasBlocker('INSUFFICIENT_PROJECT_FUNDING') ? 'done' : 'missing',
        href: '#budget',
        ctaLabel: !hasBlocker('INSUFFICIENT_PROJECT_FUNDING')
          ? 'ดูงบประมาณ'
          : 'ไปเติมงบประมาณ',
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
        title: 'เอกสารและการพิจารณาจริยธรรม (EC/IRB)',
        detail:
          ethicsStatus === 'done'
            ? 'เอกสารและการอนุมัติจริยธรรมครบถ้วนแล้ว'
            : ethicsStatus === 'pending'
              ? 'ส่งเอกสารแล้ว อยู่ระหว่างรอผู้ตรวจจริยธรรมพิจารณา'
              : 'ยังขาดเอกสารหรือยังไม่ได้รับอนุมัติจริยธรรมสำหรับรุ่นนี้',
        status: ethicsStatus,
        href: '#ethics',
        ctaLabel:
          ethicsStatus === 'done'
            ? 'ดูเอกสาร'
            : ethicsStatus === 'pending'
              ? 'ดูสถานะ'
              : 'ไปจัดการเอกสาร',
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
      title: 'การอนุมัติโครงการจากผู้ดูแลระบบ',
      detail:
        adminStatus === 'done'
          ? 'ได้รับการอนุมัติจากผู้ดูแลระบบแล้ว'
          : adminStatus === 'pending'
            ? 'ส่งเรื่องแล้ว อยู่ระหว่างรอผู้ดูแลระบบตรวจสอบ'
            : 'ยังไม่ได้ส่งโครงการให้ผู้ดูแลระบบพิจารณาอนุมัติ',
      status: adminStatus,
      href: '#ethics',
      ctaLabel:
        adminStatus === 'done'
          ? 'ดูสถานะ'
          : adminStatus === 'pending'
            ? 'ดูสถานะรอตรวจ'
            : 'ไปส่งตรวจโครงการ',
    });

    // Preserve any unexpected blockers (e.g., CATEGORY_BLOCKED_IN_MVP, LOCKED)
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
      const [text, link] = issues[code] ?? [code, 'approval'];
      items.push({
        key: `extra-${code}`,
        title: text,
        detail: 'ต้องแก้ไขเงื่อนไขนี้ก่อนจึงจะเผยแพร่โครงการได้',
        status: 'missing',
        href: link === 'edit' ? editor : '#' + link,
        ctaLabel: 'ไปตรวจสอบ',
      });
    }

    return items;
  }, [d, editor, shortfall]);

  const doneCount = readinessItems.filter((item) => item.status === 'done').length;
  const totalChecks = readinessItems.length;
  const missingCount = readinessItems.filter((item) => item.status === 'missing').length;
  const pendingCount = readinessItems.filter((item) => item.status === 'pending').length;
  const readinessPct = totalChecks > 0 ? Math.round((doneCount / totalChecks) * 100) : 0;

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

  function save() {
    if (ageError) return;
    run(
      async () =>
        (
          await apiRequest(base + 'targeting', {
            method: 'PUT',
            body: JSON.stringify({
              versionId: d.versionId,
              updatedAt: d.updatedAt,
              rewardSatang: satang,
              criteria_json: currentCriteria,
              quotas: [{ label: d.quotaLabel, target_count: count, criteria_json: {} }],
            }),
          })
        ).ok,
      'บันทึกกลุ่มเป้าหมายและงบประมาณแล้ว',
    );
  }

  async function upload(file: File, type: string) {
    const extension = (
      { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' } as Record<
        string,
        string
      >
    )[file.type];
    if (!extension || !file.size || file.size > 10485760) return false;
    const result = await apiRequest<{
      uploadUrl: string;
      path: string;
      isMock: boolean;
    }>(base + 'ethics-docs/upload-url', {
      method: 'POST',
      body: JSON.stringify({ mimeType: file.type, sizeBytes: file.size, extension }),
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

  return (
    <>
      {!d.sandbox && (
        <div className="cp-notice">
          โหมดอ่านอย่างเดียว สามารถคำนวณงบประมาณเบื้องต้นได้
        </div>
      )}

      {/* Step 2: Targeting, Quota & Budget */}
      <section className="cp-card space-y-5" id="target">
        <div className="cp-card-head">
          <div>
            <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <span>2. กลุ่มเป้าหมาย โควตา และงบประมาณ</span>
              <InfoTip
                label="หลักการจับคู่กลุ่มเป้าหมายหลายมิติ"
                title="วิธีคำนวณกลุ่มเป้าหมาย"
                text="หากเลือกหลายตัวเลือกในหัวข้อเดียวกัน (เช่น กทม. + ปทุมธานี) ผู้ตอบตรงอย่างน้อย 1 ข้อก็ผ่าน แต่หากเลือกข้ามหัวข้อ (เช่น อายุ + รายได้) ผู้ตอบต้องตรงครบทุกหัวข้อที่กำหนด"
                align="start"
              />
            </h2>
            <p>
              เลือกคุณสมบัติผู้ตอบได้ละเอียดครบทุกมิติ หากไม่เลือกเงื่อนไขใด ระบบจะเปิดรับผู้ตอบทุกกลุ่มที่มีอายุ 18 ปีขึ้นไปและยืนยันตัวตนแล้ว
            </p>
          </div>
          {!isFieldsetDisabled && liveSummaryChips.length > 0 && (
            <button
              type="button"
              className="cp-btn-ghost"
              onClick={clearAllTargeting}
            >
              ล้างเงื่อนไขทั้งหมด
            </button>
          )}
        </div>

        {!d.supported ? (
          <p className="cp-hint">มีหลายโควตาหรือเงื่อนไขพิเศษ ระบบจะเก็บค่าเดิมไว้</p>
        ) : (
          <fieldset className="cp-target-stack" disabled={isFieldsetDisabled}>
            {/* Section A: Age, Gender & Location */}
            <div className="cp-target-section">
              <h3 className="cp-target-section-title">ข้อมูลพื้นฐานและพื้นที่อยู่อาศัย</h3>

              {/* Age Range */}
              <div className="cp-target-group">
                <div className="cp-target-group-head">
                  <span className="cp-target-label">ช่วงอายุผู้ตอบ (ปี)</span>
                  <span className="cp-hint">เว้นว่างได้หากไม่จำกัดช่วงอายุ (ขั้นต่ำ 18 ปี)</span>
                </div>
                <div className="cp-age-row">
                  <div className="cp-field">
                    <label htmlFor="ps-age-min">อายุต่ำสุด</label>
                    <input
                      id="ps-age-min"
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="18"
                      value={ageMin}
                      onChange={(e) => setAgeMin(e.target.value)}
                    />
                  </div>
                  <span className="cp-age-sep" aria-hidden="true">ถึง</span>
                  <div className="cp-field">
                    <label htmlFor="ps-age-max">อายุสูงสุด</label>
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
                hint="ทุกเพศ"
                options={GENDER_OPTIONS}
                selected={genders}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setGenders((prev) => toggleValue(prev, v))}
              />

              <MultiChipGroup
                legend="ภูมิภาค"
                hint="ทุกภูมิภาคทั่วประเทศ"
                options={REGION_OPTIONS}
                selected={regions}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setRegions((prev) => toggleValue(prev, v))}
              />

              {/* Multi-Province Selector */}
              <div className="cp-target-group">
                <div className="cp-target-group-head">
                  <label htmlFor="ps-province-add" className="cp-target-label">
                    จังหวัดเฉพาะเจาะจง (เลือกเพิ่มได้หลายจังหวัด)
                  </label>
                  <span className="cp-hint">
                    {provinces.length === 0
                      ? 'ทุกจังหวัด'
                      : `เลือกไว้ ${provinces.length} จังหวัด`}
                  </span>
                </div>
                <div className="cp-field">
                  <select
                    id="ps-province-add"
                    value={provincePick}
                    onChange={(e) => addProvince(e.target.value)}
                  >
                    <option value="">เลือกเพิ่มจังหวัดเป้าหมาย</option>
                    {PROVINCE_OPTIONS.filter((o) => !provinces.includes(o.value)).map(
                      (o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                {provinces.length > 0 && (
                  <div className="cp-selected-tags">
                    {provinces.map((code) => {
                      const label =
                        PROVINCE_OPTIONS.find((o) => o.value === code)?.label ?? code;
                      return (
                        <span key={code} className="cp-selected-tag">
                          {label}
                          {!isFieldsetDisabled && (
                            <button
                              type="button"
                              aria-label={`นำจังหวัด${label}ออก`}
                              onClick={() =>
                                setProvinces((prev) => prev.filter((p) => p !== code))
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
            </div>

            {/* Section B: Socio-Economic Profile */}
            <div className="cp-target-section">
              <h3 className="cp-target-section-title">การศึกษา อาชีพ และรายได้</h3>

              <MultiChipGroup
                legend="ระดับการศึกษา"
                hint="ทุกระดับการศึกษา"
                options={EDUCATION_OPTIONS}
                selected={educationLevels}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setEducationLevels((prev) => toggleValue(prev, v))}
              />

              <MultiChipGroup
                legend="อาชีพ (ตรงอย่างน้อย 1 อาชีพ)"
                hint="ทุกอาชีพ"
                options={OCCUPATION_OPTIONS}
                selected={occupations}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setOccupations((prev) => toggleValue(prev, v))}
              />

              <MultiChipGroup
                legend="ช่วงรายได้ต่อเดือน"
                hint="ทุกช่วงรายได้"
                options={INCOME_RANGE_OPTIONS}
                selected={incomeRanges}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setIncomeRanges((prev) => toggleValue(prev, v))}
              />
            </div>

            {/* Section C: Interests */}
            <div className="cp-target-section">
              <h3 className="cp-target-section-title">ความสนใจและไลฟ์สไตล์</h3>

              <MultiChipGroup
                legend="หัวข้อที่สนใจ (ตรงอย่างน้อย 1 หัวข้อ)"
                hint="ทุกความสนใจ"
                options={INTEREST_OPTIONS}
                selected={interests}
                disabled={isFieldsetDisabled}
                onToggle={(v) => setInterests((prev) => toggleValue(prev, v))}
              />
            </div>

            {/* Live Targeting Summary */}
            <div className="cp-target-summary">
              <span className="cp-target-summary-label">สรุปกลุ่มเป้าหมายที่เลือก:</span>
              {liveSummaryChips.length === 0 ? (
                <span className="cp-hint">ผู้ตอบทุกกลุ่มที่มีอายุ 18 ปีขึ้นไปและยืนยันตัวตนแล้ว</span>
              ) : (
                <div className="cp-summary-pills">
                  {liveSummaryChips.map((chip) => (
                    <span key={chip} className="cp-pill cp-pill-info">
                      {chip}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Quota & Reward */}
            <div className="cp-form-grid">
              <div className="cp-field">
                <label htmlFor="ps-target">จำนวนผู้ตอบเป้าหมาย (1–100,000 คน)</label>
                <input
                  id="ps-target"
                  inputMode="numeric"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </div>

              <div className="cp-field">
                <label htmlFor="ps-reward">รางวัลต่อคน (0–5,000 บาท)</label>
                <input
                  id="ps-reward"
                  inputMode="decimal"
                  value={reward}
                  onChange={(e) => setReward(e.target.value)}
                />
              </div>
            </div>
          </fieldset>
        )}

        {d.settingsFrozen && !d.locked && (
          <div className="cp-notice">
            ตั้งค่ารุ่นนี้คงที่หลังเริ่มตรวจ หากต้องการเปลี่ยน ให้{' '}
            <a className="td-link" href={editor}>
              แก้และบันทึกร่างรุ่นใหม่
            </a>{' '}
            แล้วตั้งโควตาและตรวจใหม่
          </div>
        )}

        <div id="budget" className="cp-calc-box" aria-live="polite">
          <strong style={{ fontSize: 15 }}>
            ประมาณการงบประมาณ {dirty && '· ยังไม่ได้บันทึก'}
          </strong>
          {cost ? (
            <>
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--td-muted)' }}>
                รางวัล {money(cost.respondentRewardSatang)} + ค่าบริการ {d.bps / 100}% (
                {money(cost.platformFeeSatang)}) ต่อคน
              </p>
              <div className="cp-calc-total">
                {count.toLocaleString()} คน × {money(cost.totalPerResponseSatang)} ={' '}
                {money(cost.totalPerResponseSatang * count)}
              </div>
            </>
          ) : (
            <p className="cp-hint" style={{ margin: 0 }}>
              กรอกจำนวนเต็มตามช่วงที่กำหนด และรางวัลทศนิยมไม่เกิน 2 ตำแหน่ง
            </p>
          )}
          <p className="cp-hint" style={{ margin: 0 }}>
            ยอดพร้อมใช้ {money(d.available)} · กันไว้แล้ว {money(d.reserved)}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {!d.locked && !d.settingsFrozen && (
            <button
              type="button"
              className="cp-btn-primary"
              disabled={disabled || !dirty || !cost || Boolean(ageError)}
              onClick={save}
            >
              บันทึกการตั้งค่า
            </button>
          )}

          {!dirty && !d.locked && shortfall > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="cp-hint">ยังขาด {money(shortfall)}</span>
              <button
                type="button"
                className="cp-btn-secondary"
                disabled={blocked}
                onClick={() =>
                  run(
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
            </div>
          )}
        </div>
      </section>

      {/* Step 3: Ethics & Review */}
      <section className="cp-card space-y-4" id="ethics">
        <div className="cp-card-head">
          <div>
            <h2>3. จริยธรรมและการตรวจสอบ</h2>
            <p>
              บันทึกคำถาม ความยินยอม และโควตาก่อนเริ่มคัดกรองหรือแนบเอกสารประกอบ
            </p>
          </div>
          <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
        </div>

        <p className="cp-hint" style={{ margin: 0 }}>
          การคัดกรองเบื้องต้นช่วยแนะนำความเหมาะสม ส่วนการอนุมัติโครงการขึ้นอยู่กับผู้ตรวจพิจารณา
        </p>

        <div className="flex flex-wrap items-center gap-3">
          {d.screened ? (
            <span className="cp-pill cp-pill-success">คัดกรองเรียบร้อยแล้ว</span>
          ) : (
            <button
              type="button"
              className="cp-btn-secondary"
              disabled={!readyForCheck}
              onClick={() =>
                run(
                  () =>
                    post('ai-review', {
                      versionId: d.versionId,
                      reviewType: 'ethics',
                    }),
                  'คัดกรองเรียบร้อยแล้ว',
                )
              }
            >
              ตรวจความเสี่ยงเบื้องต้น
            </button>
          )}

          {d.canSubmit && (
            <button
              type="button"
              className="cp-btn-primary"
              disabled={blocked}
              onClick={() =>
                run(
                  () => post('publish', { ...snapshot, action: 'review' }),
                  'ส่งให้ผู้ตรวจพิจารณาแล้ว',
                )
              }
            >
              ส่งให้ผู้ตรวจพิจารณา
            </button>
          )}
        </div>

        <p style={{ margin: 0, fontSize: 13.5 }}>
          {d.ethicsRequired
            ? 'หมวดหมู่นี้ต้องผ่านการพิจารณาจริยธรรม (EC/IRB) สำหรับรุ่นนี้'
            : 'หมวดหมู่นี้ไม่บังคับการอนุมัติ EC/IRB'}
        </p>

        {d.documents.length > 0 && (
          <div className="space-y-3">
            <p className="cp-hint" style={{ margin: 0 }}>
              {d.storageReady
                ? 'รองรับไฟล์ PDF, PNG หรือ JPEG ขนาดไม่เกิน 10 MB'
                : 'ไม่สามารถอัปโหลดไฟล์ได้ในขณะนี้'}
            </p>
            {d.documents.map((doc) => (
              <div className="cp-answer-item space-y-2" key={doc.type}>
                <strong>
                  {documentNames[doc.type] ?? doc.type} ·{' '}
                  {docStatus[doc.status] ?? doc.status}
                </strong>
                {d.storageReady && !['VERIFIED', 'UPLOADED'].includes(doc.status) && (
                  <label className="cp-field">
                    <span>แนบเอกสาร {documentNames[doc.type] ?? doc.type}</span>
                    <input
                      className="w-full min-w-0"
                      type="file"
                      disabled={!readyForCheck}
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file)
                          run(() => upload(file, doc.type), 'แนบเอกสารแล้ว รอผู้ตรวจ');
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
            ))}
          </div>
        )}

        <div id="approval" className="cp-hint">
          {d.projectStatus === 'ADMIN_REVIEW' && <p>รอผู้ดูแลตรวจโครงการ</p>}
          {d.projectStatus === 'DOCUMENT_REVIEW' && <p>รอผู้ตรวจเอกสารพิจารณา</p>}
        </div>
      </section>

      {/* Step 4: Readiness Check & Publish */}
      <section className="cp-card space-y-5" id="summary">
        <div className="cp-card-head" style={{ marginBottom: 0 }}>
          <div>
            <h2>4. {published ? 'โครงการเผยแพร่แล้ว' : 'ตรวจความพร้อมก่อนเผยแพร่'}</h2>
            <p>
              รุ่น {d.versionNumber} · {d.questionCount} ข้อ · ประมาณ {d.minutes} นาที · ตอบครบแล้ว{' '}
              {d.completed.toLocaleString()} จาก {d.target.toLocaleString()} คน
            </p>
          </div>
          {!published && (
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
                ? `พร้อมเผยแพร่แล้ว (${doneCount}/${totalChecks})`
                : `ผ่านแล้ว ${doneCount} / ${totalChecks} เงื่อนไข`}
            </span>
          )}
        </div>

        {!published && (
          <div className="cp-ready-progress">
            <div className="cp-bar-track" aria-hidden="true">
              <div
                className={`cp-bar-fill ${d.blockers.length === 0 ? 'cp-bar-fill-mint' : ''}`}
                style={{ width: `${readinessPct}%` }}
              />
            </div>
            <div className="cp-ready-progress-meta">
              <span>
                ผ่านแล้ว <strong>{doneCount}</strong> ข้อ
                {missingCount > 0 && (
                  <>
                    {' '}· ยังไม่ครบ <strong className="cp-text-danger">{missingCount}</strong> ข้อ
                  </>
                )}
                {pendingCount > 0 && (
                  <>
                    {' '}· รอตรวจสอบ <strong className="cp-text-warn">{pendingCount}</strong> ข้อ
                  </>
                )}
              </span>
              <span>{readinessPct}%</span>
            </div>
          </div>
        )}

        <div className="cp-summary-grid">
          {/* Structured Target Audience Card */}
          <div className="cp-summary-card">
            <div className="cp-summary-card-head">
              <h3>คุณสมบัติกลุ่มเป้าหมาย</h3>
              {!d.locked && !d.settingsFrozen && (
                <a href="#target" className="cp-summary-edit-link">
                  แก้ไขเงื่อนไข
                </a>
              )}
            </div>

            {!d.supported ? (
              <p className="cp-hint" style={{ margin: 0 }}>
                เงื่อนไขเฉพาะโครงการ
              </p>
            ) : savedSummaryGroups.length === 0 ? (
              <div className="cp-target-summary-empty">
                เปิดรับผู้ตอบทุกกลุ่มที่มีอายุ 18 ปีขึ้นไป (ไม่จำกัดคุณสมบัติเพิ่มเติม)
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

          {/* Structured Budget Card */}
          <div className="cp-summary-card">
            <div className="cp-summary-card-head">
              <h3>งบประมาณรวมที่ต้องกันไว้</h3>
              {!d.locked && (
                <a href="#budget" className="cp-summary-edit-link">
                  จัดการงบประมาณ
                </a>
              )}
            </div>

            <div className="cp-budget-hero">
              <span className="cp-budget-total">{money(d.required)}</span>
              {shortfall > 0 ? (
                <span className="cp-pill cp-pill-danger">ยังขาด {money(shortfall)}</span>
              ) : (
                <span className="cp-pill cp-pill-success">งบประมาณเพียงพอ</span>
              )}
            </div>

            <dl className="cp-budget-rows">
              <div>
                <dt>จำนวนผู้ตอบเป้าหมาย</dt>
                <dd>{d.target.toLocaleString()} คน</dd>
              </div>
              <div>
                <dt>รางวัลต่อผู้ตอบ 1 คน</dt>
                <dd>{money(d.reward)}</dd>
              </div>
              <div>
                <dt>ค่าบริการแพลตฟอร์ม ({d.bps / 100}%)</dt>
                <dd>{money(d.fee)} / คน</dd>
              </div>
              <div>
                <dt>ยอดพร้อมใช้ในโครงการ</dt>
                <dd>{money(d.available)}</dd>
              </div>
            </dl>
          </div>
        </div>

        {dirty && (
          <div className="cp-notice">
            มีการแก้ไขกลุ่มเป้าหมายหรือโควตาด้านบนที่ยังไม่บันทึก กด <strong>บันทึกการตั้งค่า</strong> ในส่วนที่ 2 เพื่ออัปเดตสรุปนี้
          </div>
        )}

        {!published && (
          <>
            <div className="space-y-3">
              <div className="cp-ready-list-head">
                <h3>รายการตรวจความพร้อมก่อนเผยแพร่</h3>
                <p className="cp-hint" style={{ margin: 0 }}>
                  กดที่รายการกรอบสีแดงเพื่อข้ามไปดำเนินการในส่วนนั้นได้ทันที
                </p>
              </div>

              <ul className="cp-ready-list">
                {readinessItems.map((item) => (
                  <li key={item.key}>
                    <a
                      href={item.href}
                      className={`cp-ready-item cp-ready-item-${item.status}`}
                    >
                      <span className="cp-ready-icon" aria-hidden="true">
                        {item.status === 'done' ? (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        ) : item.status === 'pending' ? (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="9" />
                            <polyline points="12 7 12 12 15 14" />
                          </svg>
                        ) : (
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="12" y1="8" x2="12" y2="13" />
                            <circle cx="12" cy="17" r="0.6" fill="currentColor" />
                          </svg>
                        )}
                      </span>

                      <span className="cp-ready-body">
                        <span className="cp-ready-title-row">
                          <strong className="cp-ready-title">{item.title}</strong>
                          <span className={`cp-ready-badge cp-ready-badge-${item.status}`}>
                            {item.status === 'done'
                              ? 'ผ่านแล้ว'
                              : item.status === 'pending'
                                ? 'รอตรวจสอบ'
                                : 'ยังไม่ครบ'}
                          </span>
                        </span>
                        <span className="cp-ready-detail">{item.detail}</span>
                      </span>

                      <span className="cp-ready-cta">
                        <span>{item.ctaLabel}</span>
                        <span aria-hidden="true">→</span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {d.blockers.length === 0 && (
              <div className="cp-notice cp-notice-success">
                ผ่านเงื่อนไขที่ตรวจสอบทั้งหมดแล้ว ยืนยันด้านล่างเพื่อเผยแพร่โครงการได้ทันที
              </div>
            )}

            <div className="cp-publish-bar">
              <div className="space-y-2">
                <p className="cp-hint" style={{ margin: 0 }}>
                  เมื่อเผยแพร่ ระบบจะกันงบประมาณตามโควตาและล็อกแบบสอบถามรุ่นนี้
                </p>
                <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={blocked || !!d.blockers.length}
                    checked={confirm}
                    onChange={(e) => setConfirm(e.target.checked)}
                  />
                  <span>ตรวจเงื่อนไขและงบประมาณแล้ว</span>
                </label>
              </div>

              <button
                type="button"
                className="cp-btn-primary"
                disabled={blocked || !!d.blockers.length || !confirm}
                onClick={() =>
                  run(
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
      </section>
    </>
  );
}
