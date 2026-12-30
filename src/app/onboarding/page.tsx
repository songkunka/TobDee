'use client';

import { BirthDateInput } from './BirthDateInput';
import { DeeDee } from '@/components/brand/DeeDee';
import { areaOf, sharedPath } from '@/lib/workspace';
import { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { onboardingTarget } from '@/lib/routing';
import Link from 'next/link';
import { OnboardingShell } from '@/components/profile-ui/OnboardingShell';
import { Icon, LoadError, Loading } from '@/components/profile-ui/WorkspaceUI';
import { changedFields, useProfileEditor } from '@/components/profile-ui/useProfileEditor';
import {
  CheckboxCardGroup,
  ProvinceDropdown,
  RadioCardGroup,
  SelectDropdown,
} from '@/components/profile-ui/ProfileFields';
import {
  calculateRespondentCompletion,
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
import { WelcomeWizard, type ProfileDraft } from './WelcomeWizard';
import './onboarding.css';

const empty: ProfileDraft = {
  birth_date: null,
  birth_year: null,
  age_confirmed_18_plus: false,
  gender: null,
  marital_status: null,
  region: null,
  province: null,
  residence_type: null,
  household_size: null,
  education_level: null,
  occupations: [],
  income_range: null,
  interests: [],
  onboarding_completed_at: null,
};

const STEPS = [
  {
    id: 0,
    title: 'ข้อมูลพื้นฐาน',
    shortDesc: 'วันเกิด · เพศ',
    heading: 'ข้อมูลพื้นฐานของคุณ',
    description:
      'ยืนยันเกณฑ์อายุ 20 ปีขึ้นไป (บรรลุนิติภาวะ) พร้อมข้อมูลพื้นฐานที่ผู้วิจัยใช้กำหนดกลุ่มผู้ตอบ',
  },
  {
    id: 1,
    title: 'พื้นที่อยู่อาศัย',
    shortDesc: 'จังหวัด · ครัวเรือน',
    heading: 'พื้นที่พำนักและลักษณะครัวเรือน',
    description:
      'ช่วยให้คุณได้รับแบบสอบถามที่ตรงกับพื้นที่และบริบทการอยู่อาศัย โดยไม่ต้องระบุที่อยู่ละเอียด',
  },
  {
    id: 2,
    title: 'อาชีพและรายได้',
    shortDesc: 'การศึกษา · งาน',
    heading: 'การศึกษา อาชีพ และช่วงรายได้',
    description:
      'เป็นเกณฑ์สำคัญที่แบบสอบถามงานวิจัยและการสำรวจตลาดใช้บ่อย เลือกเฉพาะช่วงโดยประมาณได้',
  },
  {
    id: 3,
    title: 'ความสนใจ',
    shortDesc: 'หัวข้อที่สนใจ',
    heading: 'หัวข้อและไลฟ์สไตล์ที่คุณสนใจ',
    description:
      'เลือกหัวข้อที่คุณคุ้นเคยหรือสนใจ เพื่อให้ระบบแนะนำแบบสอบถามที่ตรงกับตัวคุณมากขึ้น',
  },
] as const;

export default function RespondentOnboardingPage() {
  return (
    <Suspense fallback={<Loading />}>
      <OnboardingFlow />
    </Suspense>
  );
}

function OnboardingFlow() {
  const params = useSearchParams();
  const from = params.get('from');
  const isWelcomeFlow = params.get('welcome') === '1';
  const profilePath = sharedPath('/profile', from);
  const next = onboardingTarget(params.get('next'));
  const {
    draft,
    original,
    yearSuggestion,
    ageLocked,
    cooldown,
    change,
    failed,
    saving,
    loading,
    error,
    setError,
    save,
  } = useProfileEditor(empty);

  const [step, setStep] = useState(0);

  const completed = Boolean(original?.onboarding_completed_at);
  const destination = next ?? (completed || areaOf(from) ? profilePath : '/dashboard');
  const todayIso = useMemo(
    () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date()),
    [],
  );

  const birthDate = draft.birth_date ?? '';
  const dobCheck = birthDate ? evaluateBirthDateEligibility(birthDate) : null;
  const dobFormatted = formatThaiBirthDate(birthDate);
  const legacyAgeCheck =
    !birthDate && draft.birth_year
      ? evaluateSelfDeclaredAgeEligibility(draft.birth_year, true)
      : null;

  const isAgeValid =
    ageLocked ||
    Boolean(dobCheck?.valid && dobCheck.eligible) ||
    Boolean(legacyAgeCheck?.eligible);
  const dobBlocked = Boolean(dobCheck && (!dobCheck.valid || !dobCheck.eligible));

  const completion = calculateRespondentCompletion(draft);

  const stepFilled = [
    isAgeValid && Boolean(draft.gender),
    Boolean(draft.province || draft.region),
    Boolean(draft.education_level || draft.occupations.length > 0 || draft.income_range),
    draft.interests.length > 0,
  ];

  function validateAgeBeforeProceed(): boolean {
    if (ageLocked) return true;
    if (birthDate) {
      const check = evaluateBirthDateEligibility(birthDate);
      if (!check.valid) {
        setError('กรุณาระบุวัน/เดือน/ปีเกิด (ค.ศ.) ให้ถูกต้อง');
        return false;
      }
      if (!check.eligible) {
        setError('ขออภัย เว็บไซต์นี้เปิดให้บริการเฉพาะผู้ที่มีอายุ 20 ปีขึ้นไปเท่านั้น');
        return false;
      }
      return true;
    }
    if (draft.birth_year) {
      const age = evaluateSelfDeclaredAgeEligibility(draft.birth_year, true);
      if (age.eligible) return true;
    }
    setError('กรุณาเลือกวัน/เดือน/ปีเกิดจากปฏิทินเพื่อยืนยันว่าคุณมีอายุ 20 ปีขึ้นไป');
    return false;
  }

  function goToStep(targetStep: number) {
    if (targetStep === step || saving) return;
    if (step === 0 && targetStep > 0 && !validateAgeBeforeProceed()) return;
    setError('');
    setStep(targetStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNext() {
    if (step === 0 && !validateAgeBeforeProceed()) return;
    setError('');
    setStep((prev) => Math.min(STEPS.length - 1, prev + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleBack() {
    setError('');
    setStep((prev) => Math.max(0, prev - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSave() {
    if (!validateAgeBeforeProceed()) {
      setStep(0);
      return;
    }

    const baseOriginal = original ?? empty;
    const patch: Record<string, unknown> = changedFields(baseOriginal, {
      gender: draft.gender,
      marital_status: draft.marital_status,
      province: draft.province,
      region: draft.region,
      residence_type: draft.residence_type,
      household_size: draft.household_size,
      education_level: draft.education_level,
      occupations: draft.occupations,
      income_range: draft.income_range,
      interests: draft.interests,
    });

    if (!ageLocked) {
      if (birthDate && dobCheck?.valid && dobCheck.eligible) {
        if (birthDate !== baseOriginal.birth_date || !completed || !baseOriginal.age_confirmed_18_plus) {
          patch.birth_date = birthDate;
          patch.birth_year = dobCheck.birthYear;
          patch.age_confirmed_18_plus = true;
        }
      } else if (
        draft.birth_year &&
        (!completed || draft.birth_year !== baseOriginal.birth_year || !baseOriginal.age_confirmed_18_plus)
      ) {
        patch.birth_year = draft.birth_year;
        patch.age_confirmed_18_plus = true;
      }
    }

    if (!completed) {
      patch.onboarding_completed = true;
    }

    void save(patch, destination);
  }

  const finalButtonLabel =
    next === '/my-surveys/create'
      ? 'บันทึกและไปสร้างโครงการ'
      : next === '/surveys'
        ? 'บันทึกและดูแบบสอบถาม'
        : areaOf(from)
          ? 'บันทึกและกลับโปรไฟล์'
          : completed
            ? 'บันทึกการแก้ไข'
            : 'บันทึกและเริ่มต้นใช้งาน';

  const currentStep = STEPS[step];
  const progressPercent = ((step + 1) / STEPS.length) * 100;

  return (
    <OnboardingShell
      rightAction={
        isWelcomeFlow ? undefined : (
          <Link className="td-link" href={destination}>
            {completed || areaOf(from) ? 'กลับหน้าโปรไฟล์' : 'ข้ามไปหน้าแรกก่อน'}
          </Link>
        )
      }
    >
      {loading ? (
        <Loading />
      ) : failed ? (
        <LoadError label="โปรไฟล์" />
      ) : cooldown.locked ? (
        <section className="ob-cooldown-card" aria-labelledby="ob-cooldown-title">
          <div className="ob-cooldown-icon" aria-hidden="true">
            <Icon name="clock" size={26} />
          </div>
          <h1 id="ob-cooldown-title">เปลี่ยนข้อมูลจับคู่แบบสอบถามได้วันละ 1 ครั้ง</h1>
          <p>
            คุณได้อัปเดตข้อมูลจับคู่แบบสอบถามไปแล้วล่าสุด เพื่อความยุติธรรมและป้องกันการปรับข้อมูลเพื่อทำแบบสอบถามซ้ำ
            ระบบจะอนุญาตให้แก้ไขได้อีกครั้งหลังครบ 24 ชั่วโมง
          </p>
          <div className="ob-cooldown-pill">
            <Icon name="clock" size={16} />
            <span>
              แก้ไขได้อีกครั้งในอีก <strong>{cooldown.remainingLabel}</strong>
              {cooldown.nextAllowedLabel ? ` (${cooldown.nextAllowedLabel})` : ''}
            </span>
          </div>
          <div className="ob-cooldown-actions">
            <Link href={destination} className="ob-btn-primary">
              กลับหน้าโปรไฟล์
            </Link>
          </div>
        </section>
      ) : isWelcomeFlow ? (
        <WelcomeWizard
          draft={draft}
          original={original}
          yearSuggestion={yearSuggestion}
          ageLocked={ageLocked}
          todayIso={todayIso}
          saving={saving}
          error={error}
          destination={destination}
          finalButtonLabel={finalButtonLabel}
          onChange={change}
          onError={setError}
          onSave={handleSave}
        />
      ) : (
        <div className="ob-wrap">
          <header className="ob-header">
            <div className={!completed && !ageLocked && step === 0 ? 'ob-header-copy ob-header-with-art' : 'ob-header-copy'}>
              {!completed && !ageLocked && step === 0 && (
                <DeeDee pose="survey" placement="intro" />
              )}
              <h1>การตั้งค่าข้อมูลจับคู่แบบสอบถาม</h1>
              <p>
                ข้อมูลเหล่านี้ใช้เพื่อจับคู่แบบสอบถามที่เหมาะกับคุณเท่านั้น
                ไม่ต้องกรอกชื่อจริงหรือที่อยู่ละเอียด และแก้ไขได้ทุกเมื่อในหน้าโปรไฟล์
              </p>
              <div className="ob-header-meta">
                <span className="ob-meta-pill">
                  ความครบถ้วน {completion.percent}%
                </span>
                <span>
                  ขั้นตอนที่ {step + 1} จาก {STEPS.length} · ใช้เวลาประมาณ 1 นาที
                </span>
              </div>
            </div>
          </header>

          {/* Interactive 4-Step Progress Navigation */}
          <nav className="ob-stepper" aria-label="ขั้นตอนการตั้งค่าข้อมูลจับคู่แบบสอบถาม">
            <div className="ob-step-list">
              {STEPS.map((item, idx) => {
                const isActive = idx === step;
                const isDone = stepFilled[idx] && !isActive;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={saving}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => goToStep(idx)}
                    className={
                      isActive
                        ? 'ob-step-btn ob-step-btn-active'
                        : isDone
                          ? 'ob-step-btn ob-step-btn-done'
                          : 'ob-step-btn'
                    }
                  >
                    <span className="ob-step-num" aria-hidden="true">
                      {isDone ? '✓' : idx + 1}
                    </span>
                    <span className="ob-step-text">
                      <strong>{item.title}</strong>
                      <small>{item.shortDesc}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="ob-progress-track" aria-hidden="true">
              <div
                className="ob-progress-fill"
                style={{
                  transform: `scaleX(${Math.min(1, Math.max(0, progressPercent / 100))})`,
                }}
              />
            </div>
          </nav>

          {/* Main Form Card */}
          <form
            className="ob-card"
            onSubmit={(e) => {
              e.preventDefault();
              if (step < STEPS.length - 1) {
                handleNext();
              } else {
                handleSave();
              }
            }}
          >
            <div className="ob-card-head">
              <h2>{currentStep.heading}</h2>
              <p>{currentStep.description}</p>
            </div>

            {error && (
              <p role="alert" className="ob-error-banner">
                {error}
              </p>
            )}

            {/* STEP 1: Basic Demographics */}
            {step === 0 && (
              <div className="ob-questions">
                <fieldset className="ob-question" disabled={saving || ageLocked}>
                  <legend className="sr-only">วัน/เดือน/ปีเกิด (ค.ศ.)</legend>
                  <div className="ob-q-head">
                    <div className="ob-q-title-row">
                      <label htmlFor="ob-dob-input" className="ob-q-title">
                        วัน/เดือน/ปีเกิด (ค.ศ.)
                      </label>
                      {!birthDate && legacyAgeCheck?.eligible ? (
                        <span className="ob-q-badge">บันทึกปีเกิดแล้ว</span>
                      ) : (
                        <span className="ob-q-required">จำเป็น</span>
                      )}
                    </div>
                    <p className="ob-q-hint">
                      {!birthDate && legacyAgeCheck?.eligible
                        ? `ระบบบันทึกปีเกิดของคุณไว้แล้ว (ค.ศ. ${draft.birth_year}) ซึ่งเพียงพอสำหรับการตรวจเกณฑ์อายุ 20 ปีขึ้นไปและจับคู่แบบสอบถาม ไม่จำเป็นต้องกรอกวันและเดือนเพิ่ม`
                        : 'เว็บไซต์เปิดให้บริการเฉพาะผู้ที่มีอายุ 20 ปีขึ้นไป (บรรลุนิติภาวะ) เลือกวันเกิดจากปฏิทินเพื่อตรวจเกณฑ์อายุและจับคู่แบบสอบถาม'}
                    </p>
                  </div>

                  {yearSuggestion && !ageLocked && !original?.birth_year && !draft.birth_year && (
                    <div>
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        onClick={() => change({ birth_year: yearSuggestion })}
                      >
                        ใช้ปีเกิดจากระบบยืนยันตัวตน (ค.ศ. {yearSuggestion})
                      </button>
                    </div>
                  )}

                  <div className="ob-date-row">
                    <BirthDateInput
                      id="ob-dob-input"
                      min="1900-01-01"
                      max={todayIso}
                      value={birthDate}
                      required={!draft.birth_year}
                      disabled={saving || ageLocked}
                      onChange={(val) => {
                        const check = val ? evaluateBirthDateEligibility(val) : null;
                        change({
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
                          {dobFormatted ? ` (${dobFormatted})` : draft.birth_year ? ` (ปีเกิด ค.ศ. ${draft.birth_year})` : ''}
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
                    ) : !birthDate && legacyAgeCheck?.eligible ? (
                      <p className="ob-date-status ob-date-status-ok">
                        <span>✓</span>
                        <span>
                          ใช้ปีเกิดเดิม ค.ศ. {draft.birth_year} ได้ทันที —
                          หากต้องการระบุวันและเดือนเพิ่มเติมสามารถเลือกจากปฏิทินด้านบนได้
                        </span>
                      </p>
                    ) : !birthDate && draft.birth_year ? (
                      <p className="ob-date-status ob-date-status-warn">
                        <span>
                          พบปีเกิดเดิม ค.ศ. {draft.birth_year} กรุณาตรวจสอบว่าอายุถึง 20 ปีขึ้นไป
                        </span>
                      </p>
                    ) : null}
                  </div>
                </fieldset>

                <RadioCardGroup
                  label="เพศ"
                  hint="ใช้สำหรับแบบสอบถามที่กำหนดสัดส่วนผู้ตอบตามเพศ"
                  options={GENDER_OPTIONS}
                  value={draft.gender}
                  onChange={(v) => change({ gender: v })}
                />

                <RadioCardGroup
                  label="สถานภาพสมรส"
                  hint="ช่วยให้จับคู่แบบสอบถามด้านครอบครัว การเงิน และพฤติกรรมผู้บริโภคได้แม่นยำขึ้น"
                  options={MARITAL_STATUS_OPTIONS}
                  value={draft.marital_status}
                  onChange={(v) => change({ marital_status: v })}
                />
              </div>
            )}

            {/* STEP 2: Location & Household */}
            {step === 1 && (
              <div className="ob-questions">
                <ProvinceDropdown
                  value={draft.province}
                  onChange={(province, region) =>
                    change({ province, region })
                  }
                />

                <RadioCardGroup
                  label="ลักษณะพื้นที่อยู่อาศัย"
                  hint="ช่วยแยกกลุ่มผู้ตอบระหว่างเขตเมือง ชานเมือง และต่างจังหวัด"
                  options={RESIDENCE_TYPE_OPTIONS}
                  value={draft.residence_type}
                  onChange={(v) => change({ residence_type: v })}
                  columns={3}
                />

                <RadioCardGroup
                  label="จำนวนสมาชิกในครัวเรือน (รวมตัวคุณ)"
                  hint="เป็นข้อมูลพื้นฐานสำหรับการสำรวจสินค้าอุปโภคบริโภคและพฤติกรรมการใช้จ่าย"
                  options={HOUSEHOLD_SIZE_OPTIONS}
                  value={draft.household_size}
                  onChange={(v) => change({ household_size: v })}
                />
              </div>
            )}

            {/* STEP 3: Education, Occupation & Income */}
            {step === 2 && (
              <div className="ob-questions">
                <SelectDropdown
                  id="ob-education-select"
                  label="ระดับการศึกษาสูงสุด"
                  hint="เรียงลำดับจากระดับพื้นฐานถึงระดับบัณฑิตศึกษา"
                  placeholder="— เลือกระดับการศึกษาสูงสุด —"
                  options={EDUCATION_OPTIONS}
                  value={draft.education_level}
                  onChange={(v) => change({ education_level: v })}
                />

                <CheckboxCardGroup
                  label="อาชีพหรือสถานะการทำงานปัจจุบัน"
                  hint="เลือกอาชีพหลักของคุณ หากทำควบคู่กันหลายบทบาทสามารถเลือกได้สูงสุด 3 ข้อ"
                  options={OCCUPATION_OPTIONS}
                  values={draft.occupations}
                  limit={3}
                  onChange={(occupations) => change({ occupations })}
                />

                <SelectDropdown
                  id="ob-income-select"
                  label="ช่วงรายได้ส่วนตัวเฉลี่ยต่อเดือน"
                  hint="เลือกเพียงช่วงรายได้โดยประมาณ ไม่ต้องระบุตัวเลขจริง ใช้เพื่อจับคู่แบบสอบถามด้านกำลังซื้อและบริการทางการเงิน"
                  placeholder="— เลือกช่วงรายได้ต่อเดือน —"
                  options={INCOME_RANGE_OPTIONS}
                  value={draft.income_range}
                  onChange={(v) => change({ income_range: v })}
                />
              </div>
            )}

            {/* STEP 4: Lifestyle & Interests */}
            {step === 3 && (
              <div className="ob-questions">
                <CheckboxCardGroup
                  label="หัวข้อที่คุณสนใจ"
                  hint="เลือกหัวข้อที่คุณสนใจหรือมีประสบการณ์ เพื่อให้ระบบแนะนำแบบสอบถามที่เกี่ยวข้องก่อนใคร"
                  options={INTEREST_OPTIONS}
                  values={draft.interests}
                  limit={10}
                  onChange={(interests) => change({ interests })}
                  withIcons
                />
              </div>
            )}

            {/* Step Footer Controls */}
            <div className="ob-footer">
              <div className="ob-footer-left">
                {step > 0 ? (
                  <button
                    type="button"
                    className="ob-btn-secondary"
                    disabled={saving}
                    onClick={handleBack}
                  >
                    ← ย้อนกลับ
                  </button>
                ) : (
                  <Link href={destination} className="ob-btn-ghost">
                    {completed || areaOf(from) ? 'ยกเลิก' : 'ข้ามไปทำภายหลัง'}
                  </Link>
                )}
              </div>

              <div className="ob-footer-right">
                {step < STEPS.length - 1 ? (
                  <>
                    {completed ? (
                      <button
                        type="button"
                        className="ob-btn-secondary"
                        disabled={saving || dobBlocked}
                        onClick={handleSave}
                      >
                        {saving ? 'กำลังบันทึก…' : 'บันทึกทันที'}
                      </button>
                    ) : step > 0 ? (
                      <button
                        type="button"
                        className="ob-btn-ghost"
                        disabled={saving}
                        onClick={handleNext}
                      >
                        ข้ามขั้นตอนนี้
                      </button>
                    ) : null}
                    <button
                      type="submit"
                      className="ob-btn-primary"
                      disabled={saving || (step === 0 && dobBlocked)}
                    >
                      ถัดไป →
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    className="ob-btn-primary"
                    disabled={saving || dobBlocked}
                  >
                    {saving ? 'กำลังบันทึก…' : finalButtonLabel}
                  </button>
                )}
              </div>
            </div>
          </form>

          <aside className="ob-privacy-note" aria-label="การคุ้มครองความเป็นส่วนตัว">
            <Icon name="privacy" size={18} />
            <p>
              คำตอบทุกข้อ (ยกเว้นวันเดือนปีเกิดเพื่อยืนยันอายุ 20 ปีขึ้นไป)
              เป็นข้อมูลเลือกตอบเพื่อจับคู่แบบสอบถามเท่านั้น
              ผู้วิจัยจะเห็นเฉพาะข้อมูลกลุ่มเป้าหมายแบบไม่ระบุตัวตนตามมาตรฐาน PDPA
            </p>
          </aside>
        </div>
      )}
    </OnboardingShell>
  );
}
