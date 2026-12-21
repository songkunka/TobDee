import { DeeDee } from '@/components/brand/DeeDee';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon, LoadError } from '@/components/profile-ui/WorkspaceUI';
import { getVerifiedViewer, getViewerProfile } from '@/features/auth/service';
import { sharedPath } from '@/lib/workspace';
import { decline, provinceLabel } from '@/modules/profiles/answers';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
} from '@/modules/profiles/options';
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

function getInitials(name: string) {
  const clean = name.trim();
  if (!clean) return 'TD';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function formatBirthDate(iso: unknown) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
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
  const alias = rp?.display_alias?.trim() || userRow?.display_name?.trim() || 'ผู้ใช้งาน TobDee';
  const birthDateDisplay = formatBirthDate(ctx.user.user_metadata?.birth_date);

  const identityExpired = identity?.expires_at ? Date.parse(identity.expires_at) <= Date.now() : false;
  const kycStatus = identityExpired ? 'expired' : (identity?.status ?? 'none');
  const kycPending = kycStatus === 'pending' || kycStatus === 'manual_review';
  const kycDone = false;
  const profileSetupDone = completion.percent === 100;

  const verificationSteps = [
    {
      label: 'ตั้งค่าโปรไฟล์',
      detail: profileSetupDone
        ? 'ตั้งค่าข้อมูลโปรไฟล์ครบถ้วนแล้ว'
        : completion.percent > 0
          ? `กรอกข้อมูลแล้ว ${completion.percent}% · กรุณาตั้งค่าให้ครบ`
          : 'ยังไม่ได้ตั้งค่าข้อมูลโปรไฟล์',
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
  const nextVerifyLabel = allVerified
    ? 'ดูสถานะยืนยันตัวตน'
    : 'ไปหน้ายืนยันตัวตน';

  const genderLabel = labelOf(GENDER_OPTIONS, rp?.gender);
  const regionLabel = labelOf(REGION_OPTIONS, rp?.region);
  const provinceText = labelOf(PROVINCE_OPTIONS, rp?.province);
  const locationLabel = [regionLabel, provinceText].filter(Boolean).join(' · ') || null;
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
      {/* 1. Profile Hero Card */}
      <section className="pf-hero" aria-label="ภาพรวมบัญชี">
        <div className="pf-identity">
          <div className="pf-avatar" aria-hidden="true">
            {getInitials(alias)}
          </div>
          <div className="pf-name-block">
            <h1>{alias}</h1>
            <p className="pf-email">{ctx.user.email ?? '-'}</p>
          </div>
        </div>
        <div className="pf-hero-actions">
          <Link href={sharedPath('/onboarding', from)} prefetch={false} className="pf-btn-primary">
            แก้ไขโปรไฟล์
          </Link>
          <Link href={sharedPath('/privacy-settings', from)} prefetch={false} className="pf-btn-secondary">
            <Icon name="privacy" size={17} />
            ความเป็นส่วนตัว
          </Link>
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
        {/* Category A: Core / Required Account Information */}
        <section className="pf-card" aria-labelledby="core-info-heading">
          <div className="pf-card-head">
            <div>
              <h2 id="core-info-heading">ข้อมูลบัญชีหลัก</h2>
              <p>ข้อมูลพื้นฐานที่ใช้ระบุตัวตนและดูแลบัญชีของคุณ</p>
            </div>
            <span className="pf-card-badge">ข้อมูลจำเป็น</span>
          </div>

          <dl className="pf-fields pf-fields-single">
            <div className="pf-field">
              <dt>ชื่อแสดงผล / นามแฝง</dt>
              <dd>{alias}</dd>
            </div>
            <div className="pf-field">
              <dt>อีเมลบัญชี</dt>
              <dd>{ctx.user.email ?? '-'}</dd>
            </div>
            <div className="pf-field">
              <dt>{birthDateDisplay ? 'วัน/เดือน/ปีเกิด (ค.ศ.)' : 'ปีเกิด (ค.ศ.)'}</dt>
              <dd className={birthDateDisplay || rp?.birth_year ? undefined : 'pf-field-empty'}>
                {birthDateDisplay ?? rp?.birth_year ?? 'ยังไม่ระบุ'}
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

        {/* Category B: Optional Matching Profile */}
        <section className="pf-card" aria-labelledby="extra-info-heading">
          <div className="pf-card-head">
            <div>
              <h2 id="extra-info-heading">ข้อมูลเสริมสำหรับจับคู่แบบสอบถาม</h2>
              <p>ช่วยให้ระบบแนะนำแบบสอบถามที่ตรงกับคุณได้แม่นยำขึ้น</p>
            </div>
            <Link href={sharedPath('/onboarding', from)} prefetch={false} className="pf-edit-link">
              แก้ไข →
            </Link>
          </div>

          <div className="pf-progress">
            <div className="pf-progress-row">
              <span>ความครบถ้วนของข้อมูลเสริม</span>
              <strong>{profileSetupDone && <DeeDee pose="thumb" placement="inline" />} {completion.percent}%</strong>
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
              <dt>ภูมิภาค / จังหวัดปัจจุบัน</dt>
              <dd className={locationLabel ? undefined : 'pf-field-empty'}>
                {locationLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>ระดับการศึกษา</dt>
              <dd className={educationLabel ? undefined : 'pf-field-empty'}>
                {educationLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
            <div className="pf-field">
              <dt>ช่วงรายได้ต่อเดือน</dt>
              <dd className={incomeLabel ? undefined : 'pf-field-empty'}>
                {incomeLabel ?? 'ยังไม่ระบุ'}
              </dd>
            </div>
          </dl>

          <dl className="pf-tags-group">
            <div className="pf-field">
              <dt>อาชีพ / สถานะ</dt>
              {occupationLabels.length > 0 ? (
                <dd className="pf-tags">
                  {occupationLabels.map((label) => (
                    <span key={label} className="pf-tag">{label}</span>
                  ))}
                </dd>
              ) : (
                <dd className="pf-field-empty">ยังไม่ระบุ</dd>
              )}
            </div>

            <div className="pf-field">
              <dt>ความสนใจ</dt>
              {interestLabels.length > 0 ? (
                <dd className="pf-tags">
                  {interestLabels.map((label) => (
                    <span key={label} className="pf-tag pf-tag-mint">{label}</span>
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
