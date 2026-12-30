import { DeeDee } from '@/components/brand/DeeDee';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon, LoadError } from '@/components/profile-ui/WorkspaceUI';
import { getVerifiedViewer, getViewerProfile } from '@/features/auth/service';
import { sharedPath } from '@/lib/workspace';
import { decline, provinceLabel } from '@/modules/profiles/answers';
import {
  calculateRespondentCompletion,
  evaluateAgeRecordStatus,
  evaluateBirthDateEligibility,
  evaluateMatchingProfileCooldown,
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
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
  RESIDENCE_TYPE_OPTIONS,
  regionForProvince,
} from '@/modules/profiles/options';
import { AvatarUploader } from './AvatarUploader';
import { InlineNameEditor } from './InlineNameEditor';
import './profile.css';

export const dynamic = 'force-dynamic';

function labelOf(
  options: readonly { value: string; label: string }[],
  value: string | null | undefined,
) {
  if (!value) return null;
  if (value === decline.value) return decline.label;
  if (options === PROVINCE_OPTIONS && value === 'other') return provinceLabel(value);
  return options.find((o) => o.value === value)?.label ?? value;
}

export default async function UnifiedProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/profile');

  const { supabase } = ctx;

  const [account, { data: rp, error }, { data: identity }] = await Promise.all([
    getViewerProfile(),
    supabase
      .from('respondent_profiles')
      .select(
        'display_alias, birth_year, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status, expires_at')
      .eq('user_id', ctx.userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (error || account?.error) return <LoadError label="โปรไฟล์" />;
  const userRow = account?.data;
  const completion = calculateRespondentCompletion(rp ?? {});
  const alias =
    userRow?.display_name?.trim() ||
    rp?.display_alias?.trim() ||
    'ผู้ใช้งาน TobDee';

  const appMeta = (ctx.user.app_metadata ?? {}) as Record<string, unknown>;
  const meta = (ctx.user.user_metadata ?? {}) as Record<string, unknown>;
  const rawAvatarPath = meta.avatar_path;
  const rawAvatarTs = meta.avatar_updated_at;
  const avatarUrl =
    typeof rawAvatarPath === 'string' && rawAvatarPath.startsWith(`${ctx.userId}/`)
      ? `/api/v1/profile/avatar?v=${typeof rawAvatarTs === 'number' ? rawAvatarTs : 1}`
      : null;

  const rawBirthDate =
    typeof appMeta.birth_date === 'string'
      ? appMeta.birth_date
      : typeof meta.birth_date === 'string'
        ? meta.birth_date
        : null;
  const birthDateDisplay = formatThaiBirthDate(rawBirthDate);
  const birthDateAge = rawBirthDate
    ? evaluateBirthDateEligibility(rawBirthDate).age
    : null;
  const ageRecord = evaluateAgeRecordStatus({
    birthDate: rawBirthDate,
    birthYear: rp?.birth_year,
    ageConfirmed18Plus: rp?.age_confirmed_18_plus,
  });

  const extraMeta =
    meta.matching_profile && typeof meta.matching_profile === 'object'
      ? (meta.matching_profile as Record<string, unknown>)
      : {};

  const cooldown = evaluateMatchingProfileCooldown(
    typeof meta.matching_profile_updated_at === 'string'
      ? meta.matching_profile_updated_at
      : null,
  );

  const identityExpired = identity?.expires_at
    ? Date.parse(identity.expires_at) <= Date.now()
    : false;
  const kycStatus = identityExpired ? 'expired' : (identity?.status ?? 'none');
  const kycPending = kycStatus === 'pending' || kycStatus === 'manual_review';
  const kycDone = false;
  const profileSetupDone = completion.percent === 100 && ageRecord.satisfied;

  const verificationSteps = [
    {
      label: 'การตั้งค่าข้อมูลจับคู่แบบสอบถาม',
      detail: profileSetupDone
        ? 'ตั้งค่าข้อมูลจับคู่แบบสอบถามครบถ้วนแล้ว'
        : completion.percent === 100 && !ageRecord.satisfied
          ? 'กรอกข้อมูลจับคู่ครบแล้ว เหลือยืนยันเกณฑ์อายุ 20 ปีขึ้นไป'
          : completion.percent > 0
            ? `กรอกข้อมูลแล้ว ${completion.percent}% · เติมข้อมูลให้ครบเพื่อรับแบบสอบถามที่ตรงกลุ่ม`
            : 'ยังไม่ได้ตั้งค่าข้อมูลจับคู่แบบสอบถาม',
      done: profileSetupDone,
    },
    {
      label: 'ยืนยันตัวตนด้วยบัตรประชาชน (e-KYC)',
      detail: kycDone
        ? 'ยืนยันตัวตนเรียบร้อยแล้ว'
        : kycPending
          ? 'อยู่ระหว่างรอตรวจสอบ'
          : 'จำเป็นก่อนเริ่มตอบแบบสอบถาม',
      done: kycDone,
    },
  ];

  const completedSteps = verificationSteps.filter((s) => s.done).length;
  const missingSteps = verificationSteps.filter((s) => !s.done);
  const allVerified = missingSteps.length === 0;
  const nextVerifyHref = sharedPath('/kyc', from);
  const nextVerifyLabel = allVerified ? 'ดูสถานะยืนยันตัวตน' : 'ไปหน้ายืนยันตัวตน';

  const genderLabel = labelOf(GENDER_OPTIONS, rp?.gender);
  const maritalLabel = labelOf(
    MARITAL_STATUS_OPTIONS,
    typeof extraMeta.marital_status === 'string' ? extraMeta.marital_status : null,
  );
  const provinceText = labelOf(PROVINCE_OPTIONS, rp?.province);
  const derivedRegionCode =
    rp?.province && rp.province !== decline.value
      ? regionForProvince(rp.province) ?? rp?.region
      : rp?.region;
  const regionLabel = labelOf(REGION_OPTIONS, derivedRegionCode);
  const locationLabel =
    provinceText && provinceText !== decline.label && regionLabel && regionLabel !== decline.label
      ? `${provinceText} (${regionLabel})`
      : provinceText || regionLabel || null;
  const residenceLabel = labelOf(
    RESIDENCE_TYPE_OPTIONS,
    typeof extraMeta.residence_type === 'string' ? extraMeta.residence_type : null,
  );
  const householdLabel = labelOf(
    HOUSEHOLD_SIZE_OPTIONS,
    typeof extraMeta.household_size === 'string' ? extraMeta.household_size : null,
  );
  const educationLabel = labelOf(EDUCATION_OPTIONS, rp?.education_level);
  const incomeLabel = labelOf(INCOME_RANGE_OPTIONS, rp?.income_range);
  const occupationLabels: string[] = ((rp?.occupations as string[] | null) ?? [])
    .map((o) => labelOf(OCCUPATION_OPTIONS, o))
    .filter((v): v is string => Boolean(v));
  const interestLabels: string[] = ((rp?.interests as string[] | null) ?? [])
    .map((i) => labelOf(INTEREST_OPTIONS, i))
    .filter((v): v is string => Boolean(v));

  return (
    <div className="pf-view">
      {/* 1. Redesigned Profile Identity Card (Avatar Upload + Inline Name Edit + Focused Matching Action) */}
      <section className="pf-hero" aria-label="ภาพรวมบัญชี">
        <div className="pf-hero-main">
          <AvatarUploader
            seed={ctx.userId}
            displayName={alias}
            initialAvatarUrl={avatarUrl}
          />
          <div className="pf-name-block">
            <InlineNameEditor initialName={alias} />
            <p className="pf-email">{ctx.user.email ?? '-'}</p>
            <div className="pf-hero-chips">
              <span className={profileSetupDone ? 'pf-chip pf-chip-ok' : 'pf-chip'}>
                ข้อมูลจับคู่ {completion.percent}%
              </span>
            </div>
          </div>
        </div>

        <div className="pf-hero-actions">
          {cooldown.locked ? (
            <div className="pf-cooldown-box" role="status">
              <span className="pf-cooldown-title">
                <Icon name="clock" size={15} />
                ปรับข้อมูลจับคู่ได้วันละ 1 ครั้ง
              </span>
              <small>
                แก้ไขได้อีกครั้ง{cooldown.nextAllowedLabel ? ` ${cooldown.nextAllowedLabel}` : `ในอีก ${cooldown.remainingLabel}`}
              </small>
            </div>
          ) : (
            <Link
              href={sharedPath('/onboarding', from)}
              prefetch={false}
              className="pf-btn-primary"
            >
              <span>ตั้งค่าข้อมูลจับคู่แบบสอบถาม</span>
              <Icon name="arrow" size={16} />
            </Link>
          )}
        </div>
      </section>

      {/* 2. Verification Status & Missing Steps Alert Card */}
      <section
        className={allVerified ? 'pf-verify pf-verify-done' : 'pf-verify'}
        aria-labelledby="verify-heading"
      >
        <div className="pf-verify-head">
          <div className="pf-verify-title">
            <span className="pf-verify-icon" aria-hidden="true">
              <Icon name="kyc" size={22} />
            </span>
            <div>
              <h2 id="verify-heading">
                สถานะการยืนยันตัวตน ({completedSteps}/{verificationSteps.length} ขั้นตอน)
              </h2>
              <p>
                {allVerified
                  ? 'บัญชีของคุณยืนยันตัวตนครบทุกขั้นตอนแล้ว'
                  : `คุณยังขาด ${missingSteps.length} ขั้นตอน: ${missingSteps.map((s) => s.label).join(', ')}`}
              </p>
            </div>
          </div>
          <Link href={nextVerifyHref} prefetch={false} className="pf-verify-cta">
            {nextVerifyLabel}
            <Icon name="arrow" size={16} />
          </Link>
        </div>

        <ol className="pf-verify-steps">
          {verificationSteps.map((step, index) => (
            <li
              key={step.label}
              className={step.done ? 'pf-vstep pf-vstep-done' : 'pf-vstep pf-vstep-missing'}
            >
              <span className="pf-vstep-dot" aria-hidden="true">
                {step.done ? '✓' : index + 1}
              </span>
              <div>
                <strong>{step.label}</strong>
                <small>{step.detail}</small>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* 3. Separated Information Categories */}
      <div className="pf-sections">
        {/* Category A: Core Account Information */}
        <section className="pf-card" aria-labelledby="core-info-heading">
          <div className="pf-card-head">
            <div>
              <h2 id="core-info-heading">ข้อมูลบัญชีหลัก</h2>
              <p>ข้อมูลบัญชีและความเป็นส่วนตัวของคุณ (ไม่เปิดเผยต่อผู้วิจัย)</p>
            </div>
            <span className="pf-card-badge">ข้อมูลบัญชี</span>
          </div>

          <dl className="pf-fields pf-fields-single">
            <div className="pf-field">
              <dt>อีเมลบัญชี</dt>
              <dd>{ctx.user.email ?? '-'}</dd>
            </div>
            <div className="pf-field">
              <dt>{birthDateDisplay ? 'วัน/เดือน/ปีเกิด (ค.ศ.)' : 'ปีเกิด (ค.ศ.)'}</dt>
              <dd className={birthDateDisplay || rp?.birth_year ? undefined : 'pf-field-empty'}>
                {birthDateDisplay
                  ? `${birthDateDisplay}${birthDateAge != null ? ` (${birthDateAge} ปี)` : ''}`
                  : rp?.birth_year
                    ? `ค.ศ. ${rp.birth_year}${ageRecord.satisfied ? ' (เพียงพอสำหรับจับคู่แบบสอบถาม)' : ''}`
                    : 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>เกณฑ์อายุผู้ใช้งาน</dt>
              <dd className={ageRecord.satisfied ? 'pf-field-ok' : 'pf-field-empty'}>
                {ageRecord.satisfied
                  ? ageRecord.source === 'birth_year'
                    ? 'ยืนยันอายุ 20 ปีขึ้นไปจากปีเกิดแล้ว (ไม่ต้องกรอกวันเดือนเพิ่ม)'
                    : 'ยืนยันอายุ 20 ปีขึ้นไปเรียบร้อย'
                  : 'ยังไม่ได้ระบุข้อมูลอายุ'}
              </dd>
            </div>
          </dl>

          <Link href={sharedPath('/privacy-settings', from)} prefetch={false} className="pf-sublink">
            <span className="pf-sublink-left">
              <Icon name="privacy" size={19} />
              <span>
                <strong>ความเป็นส่วนตัว &amp; PDPA</strong>
                <small>จัดการข้อมูลส่วนบุคคลและคำขอลบข้อมูล</small>
              </span>
            </span>
            <Icon name="chevron" size={15} />
          </Link>
        </section>

        {/* Category B: Demographic Matching Profile */}
        <section className="pf-card" aria-labelledby="extra-info-heading">
          <div className="pf-card-head">
            <div>
              <h2 id="extra-info-heading">ข้อมูลจับคู่แบบสอบถาม</h2>
              <p>เปลี่ยนได้วันละ 1 ครั้ง (ทุก 24 ชั่วโมง) เพื่อความยุติธรรมในการคัดกรอง</p>
            </div>
            {cooldown.locked ? (
              <span className="pf-edit-locked" title={`แก้ไขได้อีกครั้งในอีก ${cooldown.remainingLabel}`}>
                <Icon name="clock" size={13} />
                อีก {cooldown.remainingLabel}
              </span>
            ) : (
              <Link href={sharedPath('/onboarding', from)} prefetch={false} className="pf-edit-link">
                แก้ไข →
              </Link>
            )}
          </div>

          <div className="pf-progress">
            <div className="pf-progress-row">
              <span>ความครบถ้วนของข้อมูลจับคู่</span>
              <strong>
                {profileSetupDone && <DeeDee pose="thumb" placement="inline" />} {completion.percent}%
              </strong>
            </div>
            <div className="pf-bar" aria-hidden="true">
              <span style={{ width: `${completion.percent}%` }} />
            </div>
          </div>

          <dl className="pf-fields">
            <div className="pf-field">
              <dt>เพศ</dt>
              <dd className={genderLabel ? undefined : 'pf-field-empty'}>
                {genderLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>สถานภาพสมรส</dt>
              <dd className={maritalLabel ? undefined : 'pf-field-empty'}>
                {maritalLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>จังหวัดที่พำนักปัจจุบัน</dt>
              <dd className={locationLabel ? undefined : 'pf-field-empty'}>
                {locationLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>ลักษณะพื้นที่อยู่อาศัย</dt>
              <dd className={residenceLabel ? undefined : 'pf-field-empty'}>
                {residenceLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>จำนวนสมาชิกในครัวเรือน</dt>
              <dd className={householdLabel ? undefined : 'pf-field-empty'}>
                {householdLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>ระดับการศึกษาสูงสุด</dt>
              <dd className={educationLabel ? undefined : 'pf-field-empty'}>
                {educationLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field pf-field-span">
              <dt>ช่วงรายได้ส่วนตัวเฉลี่ยต่อเดือน</dt>
              <dd className={incomeLabel ? undefined : 'pf-field-empty'}>
                {incomeLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
          </dl>

          <dl className="pf-tags-group">
            <div className="pf-field">
              <dt>อาชีพ / สถานะการทำงาน</dt>
              {occupationLabels.length > 0 ? (
                <dd className="pf-tags">
                  {occupationLabels.map((label) => (
                    <span key={label} className="pf-tag">
                      {label}
                    </span>
                  ))}
                </dd>
              ) : (
                <dd className="pf-field-empty">ยังไม่ระบุ</dd>
              )}
            </div>

            <div className="pf-field">
              <dt>หัวข้อที่สนใจ</dt>
              {interestLabels.length > 0 ? (
                <dd className="pf-tags">
                  {interestLabels.map((label) => (
                    <span key={label} className="pf-tag pf-tag-mint">
                      {label}
                    </span>
                  ))}
                </dd>
              ) : (
                <dd className="pf-field-empty">ยังไม่ระบุ</dd>
              )}
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
