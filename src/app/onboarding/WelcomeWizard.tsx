'use client';

import { useState } from 'react';
import Link from 'next/link';
import { DeeDee } from '@/components/brand/DeeDee';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import {
  CheckboxCardGroup,
  ProvinceDropdown,
  RadioCardGroup,
  SelectDropdown,
} from '@/components/profile-ui/ProfileFields';
import { BirthDateInput } from './BirthDateInput';
import {
  evaluateBirthDateEligibility,
  evaluateSelfDeclaredAgeEligibility,
  formatThaiBirthDate,
} from '@/modules/profiles/completion';
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  HOUSEHOLD_SIZE_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  MARITAL_STATUS_OPTIONS,
  OCCUPATION_OPTIONS,
  RESIDENCE_TYPE_OPTIONS,
} from '@/modules/profiles/options';

export interface ProfileDraft {
  birth_date: string | null;
  birth_year: number | null;
  age_confirmed_18_plus: boolean;
  gender: string | null;
  marital_status: string | null;
  region: string | null;
  province: string | null;
  residence_type: string | null;
  household_size: string | null;
  education_level: string | null;
  occupations: string[];
  income_range: string | null;
  interests: string[];
  onboarding_completed_at: string | null;
}

type DeeDeePose =
  | 'hello'
  | 'survey'
  | 'point'
  | 'map'
  | 'sit'
  | 'read'
  | 'reward'
  | 'thumb';

interface SlideMeta {
  id: string;
  section: string;
  question: string;
  subtitle: string;
  pose: DeeDeePose;
  required?: boolean;
}

const SLIDES: readonly SlideMeta[] = [
  {
    id: 'dob',
    section: 'ข้อมูลพื้นฐาน',
    question: 'วัน/เดือน/ปีเกิดของคุณคือวันไหน?',
    subtitle:
      'เลือกจากปฏิทินให้ตรงกับข้อมูลบนบัตรประชาชนของคุณ เพื่อยืนยันสิทธิ์การใช้งานสำหรับผู้ที่มีอายุ 20 ปีขึ้นไป (บรรลุนิติภาวะ)',
    pose: 'hello',
    required: true,
  },
  {
    id: 'gender',
    section: 'ข้อมูลพื้นฐาน',
    question: 'คุณระบุเพศของตนเองว่าอย่างไร?',
    subtitle: 'ใช้สำหรับแบบสอบถามที่กำหนดสัดส่วนผู้ตอบตามเพศ',
    pose: 'survey',
  },
  {
    id: 'marital',
    section: 'ข้อมูลพื้นฐาน',
    question: 'สถานภาพสมรสปัจจุบันของคุณ?',
    subtitle: 'ช่วยให้ระบบจับคู่แบบสอบถามด้านไลฟ์สไตล์ ครอบครัว และบริการทางการเงินได้แม่นยำขึ้น',
    pose: 'point',
  },
  {
    id: 'province',
    section: 'พื้นที่อยู่อาศัย',
    question: 'ตอนนี้คุณพำนักอยู่ที่จังหวัดไหน?',
    subtitle: 'เลือกจากรายชื่อครบทั้ง 77 จังหวัด ระบบจะจัดกลุ่มภูมิภาคให้อัตโนมัติ ไม่ต้องระบุที่อยู่ละเอียด',
    pose: 'map',
  },
  {
    id: 'residence',
    section: 'พื้นที่อยู่อาศัย',
    question: 'บริเวณที่คุณอยู่อาศัยมีลักษณะแบบไหน?',
    subtitle: 'ช่วยแยกบริบทการใช้ชีวิตระหว่างเขตเมือง ชานเมือง และต่างจังหวัด',
    pose: 'point',
  },
  {
    id: 'household',
    section: 'พื้นที่อยู่อาศัย',
    question: 'ในครัวเรือนของคุณมีสมาชิกทั้งหมดกี่คน?',
    subtitle: 'นับรวมตัวคุณเอง ใช้สำหรับการสำรวจสินค้าอุปโภคบริโภคและพฤติกรรมการใช้จ่าย',
    pose: 'sit',
  },
  {
    id: 'education',
    section: 'อาชีพและรายได้',
    question: 'ระดับการศึกษาสูงสุดของคุณ?',
    subtitle: 'เรียงลำดับจากระดับพื้นฐานถึงระดับบัณฑิตศึกษา',
    pose: 'read',
  },
  {
    id: 'occupation',
    section: 'อาชีพและรายได้',
    question: 'ปัจจุบันคุณทำอาชีพหรืออยู่ในสถานะไหน?',
    subtitle: 'เลือกอาชีพหลักของคุณ หากทำควบคู่กันหลายบทบาทสามารถเลือกได้สูงสุด 3 ข้อ',
    pose: 'survey',
  },
  {
    id: 'income',
    section: 'อาชีพและรายได้',
    question: 'ช่วงรายได้ส่วนตัวเฉลี่ยต่อเดือนประมาณเท่าไหร่?',
    subtitle: 'เลือกเพียงช่วงรายได้โดยประมาณ ไม่ต้องระบุตัวเลขจริง ใช้เพื่อจับคู่กลุ่มเป้าหมายเท่านั้น',
    pose: 'reward',
  },
  {
    id: 'interests',
    section: 'ความสนใจ',
    question: 'ข้อสุดท้ายแล้ว! คุณสนใจหัวข้อไหนเป็นพิเศษ?',
    subtitle: 'เลือกหัวข้อที่คุณคุ้นเคยหรือสนใจ (สูงสุด 10 ข้อ) เพื่อให้แบบสอบถามที่ตรงใจแสดงขึ้นก่อนใคร',
    pose: 'thumb',
  },
];

interface WelcomeWizardProps {
  draft: ProfileDraft;
  original: ProfileDraft | null;
  yearSuggestion: number | null;
  ageLocked: boolean;
  todayIso: string;
  saving: boolean;
  error: string;
  destination: string;
  finalButtonLabel: string;
  onChange: (fields: Partial<ProfileDraft>) => void;
  onError: (msg: string) => void;
  onSave: () => void;
}

export function WelcomeWizard({
  draft,
  original,
  yearSuggestion,
  ageLocked,
  todayIso,
  saving,
  error,
  destination,
  finalButtonLabel,
  onChange,
  onError,
  onSave,
}: WelcomeWizardProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');

  const total = SLIDES.length;
  const slide = SLIDES[index];
  const progress = (index + 1) / total;

  const birthDate = draft.birth_date ?? '';
  const dobCheck = birthDate ? evaluateBirthDateEligibility(birthDate) : null;
  const dobFormatted = formatThaiBirthDate(birthDate);
  const dobBlocked = Boolean(dobCheck && (!dobCheck.valid || !dobCheck.eligible));
  const legacyAgeEligible =
    !birthDate && draft.birth_year
      ? evaluateSelfDeclaredAgeEligibility(draft.birth_year, true).eligible
      : false;
  const isDobEligible =
    ageLocked || Boolean(dobCheck?.valid && dobCheck.eligible) || legacyAgeEligible;

  const currentHasAnswer =
    index === 0
      ? isDobEligible
      : index === 1
        ? Boolean(draft.gender)
        : index === 2
          ? Boolean(draft.marital_status)
          : index === 3
            ? Boolean(draft.province)
            : index === 4
              ? Boolean(draft.residence_type)
              : index === 5
                ? Boolean(draft.household_size)
                : index === 6
                  ? Boolean(draft.education_level)
                  : index === 7
                    ? draft.occupations.length > 0
                    : index === 8
                      ? Boolean(draft.income_range)
                      : draft.interests.length > 0;

  const isLast = index === total - 1;
  const canProceed = !saving && currentHasAnswer && !(index === 0 && dobBlocked);

  function advanceSlide() {
    onError('');
    if (index < total - 1) {
      setDirection('next');
      setIndex((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      onSave();
    }
  }

  function handleNext() {
    if (!canProceed) return;
    advanceSlide();
  }

  function handleSkip() {
    if (saving || slide.required) return;
    advanceSlide();
  }

  function handleBack() {
    if (saving || index === 0) return;
    onError('');
    setDirection('prev');
    setIndex((prev) => prev - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="wiz-wrap">
      {/* Focused Journey Progress Header */}
      <div className="wiz-top">
        <div className="wiz-top-row">
          <span className="wiz-section-pill">{slide.section}</span>
          <span className="wiz-counter">
            ข้อ <strong>{index + 1}</strong> / {total}
          </span>
        </div>
        <div className="wiz-track" aria-hidden="true">
          <div
            className="wiz-track-fill"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </div>

      {/* Single-Question Focused Card */}
      <form
        className="wiz-card"
        onSubmit={(e) => {
          e.preventDefault();
          handleNext();
        }}
      >
        <div
          key={slide.id}
          className={
            direction === 'next'
              ? 'wiz-stage wiz-enter-next'
              : 'wiz-stage wiz-enter-prev'
          }
        >
          <div className="wiz-head">
            <div className="wiz-head-copy">
              <h1>{slide.question}</h1>
              <p>{slide.subtitle}</p>
            </div>
            <div className="wiz-mascot" aria-hidden="true">
              <DeeDee pose={slide.pose} placement="loading" />
            </div>
          </div>

          {error && (
            <p role="alert" className="ob-error-banner">
              {error}
            </p>
          )}

          <div className="wiz-body">
            {index === 0 && (
              <fieldset className="ob-question" disabled={saving || ageLocked}>
                <legend className="sr-only">วัน/เดือน/ปีเกิด (ค.ศ.)</legend>
                {yearSuggestion && !ageLocked && !original?.birth_year && !draft.birth_year && (
                  <div>
                    <button
                      type="button"
                      className="ob-btn-secondary"
                      onClick={() => onChange({ birth_year: yearSuggestion })}
                    >
                      ใช้ปีเกิดจากระบบยืนยันตัวตน (ค.ศ. {yearSuggestion})
                    </button>
                  </div>
                )}
                <div className="ob-date-row">
                  <label htmlFor="wiz-dob-input" className="wiz-field-label">
                    วัน/เดือน/ปีเกิด (ค.ศ.)
                  </label>
                  <BirthDateInput
                    id="wiz-dob-input"
                    min="1900-01-01"
                    max={todayIso}
                    value={birthDate}
                    required={!draft.birth_year}
                    disabled={saving || ageLocked}
                    onChange={(val) => {
                      const check = val ? evaluateBirthDateEligibility(val) : null;
                      onChange({
                        birth_date: val || null,
                        birth_year: check?.birthYear ?? (val ? null : draft.birth_year),
                        age_confirmed_18_plus: Boolean(check?.eligible),
                      });
                    }}
                  />

                  {ageLocked ? (
                    <p className="ob-date-status ob-date-status-locked">
                      <Icon name="privacy" size={16} />
                      <span>
                        ยืนยันวันเกิดตามบัตรประชาชนแล้ว
                        {dobFormatted
                          ? ` (${dobFormatted})`
                          : draft.birth_year
                            ? ` (ปีเกิด ค.ศ. ${draft.birth_year})`
                            : ''}
                      </span>
                    </p>
                  ) : dobBlocked ? (
                    <p className="ob-date-status ob-date-status-error" role="alert">
                      <span>!</span>
                      <span>
                        {dobCheck?.valid === false
                          ? 'กรุณาเลือกวัน/เดือน/ปีเกิด (ค.ศ.) ให้ถูกต้อง'
                          : 'ขออภัย เว็บไซต์นี้เปิดให้บริการเฉพาะผู้ที่มีอายุ 20 ปีขึ้นไปเท่านั้น'}
                      </span>
                    </p>
                  ) : null}
                </div>
              </fieldset>
            )}

            {index === 1 && (
              <RadioCardGroup
                label="เพศ"
                options={GENDER_OPTIONS}
                value={draft.gender}
                onChange={(v) => onChange({ gender: v })}
              />
            )}

            {index === 2 && (
              <RadioCardGroup
                label="สถานภาพสมรส"
                options={MARITAL_STATUS_OPTIONS}
                value={draft.marital_status}
                onChange={(v) => onChange({ marital_status: v })}
              />
            )}

            {index === 3 && (
              <ProvinceDropdown
                value={draft.province}
                onChange={(province, region) => onChange({ province, region })}
              />
            )}

            {index === 4 && (
              <RadioCardGroup
                label="ลักษณะพื้นที่อยู่อาศัย"
                options={RESIDENCE_TYPE_OPTIONS}
                value={draft.residence_type}
                onChange={(v) => onChange({ residence_type: v })}
                columns={3}
              />
            )}

            {index === 5 && (
              <RadioCardGroup
                label="จำนวนสมาชิกในครัวเรือน"
                options={HOUSEHOLD_SIZE_OPTIONS}
                value={draft.household_size}
                onChange={(v) => onChange({ household_size: v })}
              />
            )}

            {index === 6 && (
              <SelectDropdown
                id="wiz-education-select"
                label="ระดับการศึกษาสูงสุด"
                placeholder="— เลือกระดับการศึกษาสูงสุด —"
                options={EDUCATION_OPTIONS}
                value={draft.education_level}
                onChange={(v) => onChange({ education_level: v })}
              />
            )}

            {index === 7 && (
              <CheckboxCardGroup
                label="อาชีพหรือสถานะการทำงาน"
                options={OCCUPATION_OPTIONS}
                values={draft.occupations}
                limit={3}
                onChange={(occupations) => onChange({ occupations })}
              />
            )}

            {index === 8 && (
              <SelectDropdown
                id="wiz-income-select"
                label="ช่วงรายได้ส่วนตัวเฉลี่ยต่อเดือน"
                placeholder="— เลือกช่วงรายได้ต่อเดือน —"
                options={INCOME_RANGE_OPTIONS}
                value={draft.income_range}
                onChange={(v) => onChange({ income_range: v })}
              />
            )}

            {index === 9 && (
              <CheckboxCardGroup
                label="หัวข้อที่คุณสนใจ"
                options={INTEREST_OPTIONS}
                values={draft.interests}
                limit={10}
                onChange={(interests) => onChange({ interests })}
                withIcons
              />
            )}
          </div>
        </div>

        {/* Action Bar: Primary CTA locks until answered; Skip is intentionally subtle below */}
        <div className="wiz-actions">
          <div className="wiz-action-row">
            {index > 0 && (
              <button
                type="button"
                className="wiz-back-btn"
                disabled={saving}
                onClick={handleBack}
              >
                ← ย้อนกลับ
              </button>
            )}
            <button
              type="submit"
              disabled={!canProceed}
              className={
                canProceed
                  ? 'wiz-next-btn wiz-next-btn-ready'
                  : 'wiz-next-btn wiz-next-btn-locked'
              }
            >
              {saving
                ? 'กำลังบันทึก…'
                : isLast
                  ? finalButtonLabel
                  : 'ถัดไป →'}
            </button>
          </div>

          {!slide.required && !currentHasAnswer && (
            <div className="wiz-skip-row">
              <button
                type="button"
                className="wiz-quiet-skip"
                disabled={saving}
                onClick={handleSkip}
              >
                {isLast ? 'ข้ามข้อนี้และเริ่มต้นใช้งาน' : 'ข้ามข้อนี้'}
              </button>
            </div>
          )}
        </div>
      </form>

      {/* Quiet Privacy Line + Ultra-Subtle Exit */}
      <footer className="wiz-subfooter">
        <p className="wiz-privacy-inline">
          <Icon name="privacy" size={15} />
          <span>ข้อมูลใช้เพื่อจับคู่แบบสอบถามเท่านั้น ไม่เปิดเผยตัวตนจริงให้ผู้วิจัย</span>
        </p>
        <Link href={destination} className="wiz-defer-link">
          ไว้ตั้งค่าภายหลัง
        </Link>
      </footer>
    </div>
  );
}
