import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { getVerifiedViewer } from '@/features/auth/service';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { sharedPath } from '@/lib/workspace';
import { getUserIdentitySummary } from '@/modules/identity/service';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';
import { IdentityVerificationCardWithRefresh } from './IdentityVerificationCard';
import './kyc.css';

export const dynamic = 'force-dynamic';

const SAFE_SURVEY_RETURN_RE = /^\/surveys\/[0-9a-f-]+$/i;

function ProfileSetupVisual({ done }: { done: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 120" fill="none">
      <rect
        x="26"
        y="14"
        width="166"
        height="92"
        rx="14"
        fill="var(--td-surface)"
        stroke="var(--td-line)"
        strokeWidth="1.6"
      />
      <circle cx="62" cy="52" r="16" fill="var(--td-tint)" />
      <circle cx="62" cy="48" r="5.5" fill="var(--td-emerald)" />
      <path
        d="M51 62c2.2-4.6 6-6.5 11-6.5s8.8 1.9 11 6.5"
        stroke="var(--td-emerald)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <rect x="90" y="37" width="74" height="7" rx="3.5" fill="var(--td-ink)" opacity="0.85" />
      <rect x="90" y="51" width="54" height="5.5" rx="2.75" fill="var(--td-muted)" opacity="0.55" />
      <rect x="46" y="79" width="44" height="14" rx="7" fill="var(--td-tint)" />
      <rect x="97" y="79" width="54" height="14" rx="7" fill="var(--td-tint)" opacity="0.85" />
      <circle
        cx="196"
        cy="78"
        r="22"
        fill={done ? 'var(--td-emerald)' : 'var(--td-navy)'}
        stroke="var(--td-surface)"
        strokeWidth="4"
      />
      {done ? (
        <path
          d="M188.5 78.2l5 5 10-10.2"
          stroke="#ffffff"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M196 70v8l5 3"
          stroke="#ffffff"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function IdCardVisual({ done }: { done: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 120" fill="none">
      <rect
        x="20"
        y="16"
        width="168"
        height="88"
        rx="14"
        fill="var(--td-surface)"
        stroke="var(--td-line)"
        strokeWidth="1.6"
      />
      <rect x="20" y="16" width="168" height="20" rx="14" fill="var(--td-tint)" />
      <rect x="20" y="26" width="168" height="10" fill="var(--td-tint)" />
      <rect
        x="34"
        y="23"
        width="58"
        height="5.5"
        rx="2.75"
        fill="var(--td-emerald)"
        fillOpacity="0.7"
      />
      <rect x="34" y="46" width="40" height="44" rx="8" fill="var(--td-tint)" />
      <circle cx="54" cy="61" r="8.5" fill="var(--td-emerald)" />
      <path d="M41 85c2.2-6.2 6.8-9 13-9s10.8 2.8 13 9" fill="var(--td-emerald)" />
      <rect x="86" y="50" width="76" height="6.5" rx="3.25" fill="var(--td-ink)" opacity="0.85" />
      <rect x="86" y="64" width="56" height="5.5" rx="2.75" fill="var(--td-muted)" opacity="0.55" />
      <rect x="86" y="76" width="66" height="5.5" rx="2.75" fill="var(--td-muted)" opacity="0.38" />
      <path
        d="M198 44l18 6.8v14.5c0 11.4-7.6 21-18 24.8-10.4-3.8-18-13.4-18-24.8V50.8L198 44Z"
        fill={done ? 'var(--td-emerald)' : 'var(--td-navy)'}
        stroke="var(--td-surface)"
        strokeWidth="3.5"
      />
      <path
        d="M190.5 67.5l5 5 10-10.2"
        stroke="#ffffff"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function getKycBadgeMeta(
  status: string,
  kycDone: boolean,
): { label: string; className: string } {
  if (kycDone) {
    return { label: '✓ ยืนยันแล้ว', className: 'kyc-status kyc-status-done' };
  }
  if (status === 'pending' || status === 'manual_review') {
    return { label: 'กำลังตรวจสอบ', className: 'kyc-status kyc-status-pending' };
  }
  if (status === 'rejected') {
    return { label: 'ไม่ผ่านการยืนยัน', className: 'kyc-status kyc-status-error' };
  }
  if (status === 'expired') {
    return { label: 'หมดอายุแล้ว', className: 'kyc-status kyc-status-error' };
  }
  return { label: 'ยังไม่ได้ยืนยัน', className: 'kyc-status kyc-status-todo' };
}

export default async function RespondentKycPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    kyc_return?: string;
    verificationSessionId?: string;
    sessionId?: string;
  }>;
}) {
  const { from, kyc_return, verificationSessionId, sessionId } = await searchParams;
  const viewer = await getVerifiedViewer();
  if (!viewer) redirect('/login?next=/kyc');
  const { supabase, user } = viewer;

  const [{ data: rp }, identitySummary] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select(
        'display_alias, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
    getUserIdentitySummary(user.id, { supabase }),
  ]);

  const { readiness } = getIdentityProviderStatus();
  const completion = calculateRespondentCompletion(rp ?? {});
  const profileDone = completion.percent === 100;

  const kycDone =
    identitySummary.status === 'verified' &&
    identitySummary.isVerifiedByLiveProvider;
  const kycBadge = getKycBadgeMeta(identitySummary.status, kycDone);

  const doneCount = Number(profileDone) + Number(kycDone);
  const allDone = doneCount === 2;
  const progressRatio = doneCount / 2;

  const returnSessionId =
    verificationSessionId?.trim() || sessionId?.trim() || null;
  const isReturnFlow = kyc_return === '1' || Boolean(returnSessionId);
  const safeSurveyReturnPath =
    from && SAFE_SURVEY_RETURN_RE.test(from) ? from : null;

  return (
    <div className="kyc-view">
      {/* 2-Step Journey Header with Progress Bar & Verified Shield Pill */}
      <header className="kyc-hero">
        <div className="kyc-head">
          <div className="kyc-head-copy">
            <h1>สถานะการยืนยันตัวตน</h1>
            <p>
              ดำเนินการให้ครบทั้ง 2 ขั้นตอน (ข้อมูลจับคู่สำหรับผู้ที่มีอายุ 20 ปีขึ้นไป
              และการยืนยันตัวตนด้วยบัตรประชาชน) เพื่อป้องกันบัญชีซ้ำและคุ้มครองสิทธิ์การถอนเงินรางวัลของคุณ
            </p>
          </div>

          <div className="kyc-head-badges">
            {kycDone && (
              <span className="kyc-shield-pill">
                <Icon name="privacy" size={16} />
                <span>ยืนยันตัวตนแล้ว</span>
              </span>
            )}
            <span
              className={
                allDone
                  ? 'kyc-progress-pill kyc-progress-pill-done'
                  : 'kyc-progress-pill'
              }
            >
              ความคืบหน้า <strong>{doneCount}/2 ขั้นตอน</strong>
            </span>
          </div>
        </div>

        <div
          className="kyc-journey-bar"
          role="progressbar"
          aria-label="ความคืบหน้าการยืนยันตัวตน"
          aria-valuemin={0}
          aria-valuemax={2}
          aria-valuenow={doneCount}
        >
          <span
            className="kyc-journey-bar-fill"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>
      </header>

      {/* Two Core Verification Steps */}
      <div className="kyc-two">
        {/* Part 1: Profile Setup */}
        <section
          className={
            profileDone ? 'kyc-option-card kyc-option-done' : 'kyc-option-card'
          }
        >
          <div className="kyc-card-top-group">
            <div className="kyc-option-top">
              <span className="kyc-step-tag">ขั้นตอนที่ 1</span>
              <span
                className={
                  profileDone
                    ? 'kyc-status kyc-status-done'
                    : 'kyc-status kyc-status-todo'
                }
              >
                {profileDone
                  ? '✓ เสร็จแล้ว'
                  : completion.percent > 0
                    ? `กรอกแล้ว ${completion.percent}%`
                    : 'ยังไม่เริ่ม'}
              </span>
            </div>

            <div className="kyc-visual">
              <ProfileSetupVisual done={profileDone} />
            </div>

            <div className="kyc-body">
              <h2>ตั้งค่าข้อมูลจับคู่แบบสอบถาม</h2>
              <p>
                กรอกข้อมูลพื้นฐาน ยืนยันเกณฑ์อายุ 20 ปีขึ้นไป และเลือกความสนใจให้ครบ
                เพื่อจับคู่แบบสอบถามที่เหมาะกับคุณได้อย่างแม่นยำ
              </p>
            </div>
          </div>

          <div className="kyc-action">
            <Link
              href={sharedPath('/onboarding', from)}
              prefetch={false}
              className={profileDone ? 'kyc-btn-secondary' : 'kyc-btn-primary'}
            >
              <span>
                {profileDone
                  ? 'แก้ไขข้อมูลจับคู่แบบสอบถาม'
                  : 'ไปตั้งค่าข้อมูลจับคู่แบบสอบถาม'}
              </span>
              <Icon name="arrow" size={17} />
            </Link>
          </div>
        </section>

        {/* Part 2: National ID Verification (e-KYC) */}
        <section
          className={
            kycDone ? 'kyc-option-card kyc-option-done' : 'kyc-option-card'
          }
        >
          <div className="kyc-card-top-group">
            <div className="kyc-option-top">
              <span className="kyc-step-tag">ขั้นตอนที่ 2</span>
              <span className={kycBadge.className}>{kycBadge.label}</span>
            </div>

            <div className="kyc-visual">
              <IdCardVisual done={kycDone} />
            </div>

            <div className="kyc-body">
              <h2>ยืนยันตัวตนด้วยบัตรประชาชน</h2>
              <p>
                ยืนยันตัวตนผ่านระบบ eKYC เพื่อตรวจสอบเกณฑ์อายุ 20 ปีขึ้นไป
                ป้องกันการสร้างบัญชีซ้ำ และคุ้มครองความถูกต้องของการรับเงินรางวัล
              </p>
            </div>
          </div>

          <IdentityVerificationCardWithRefresh
            readiness={readiness}
            initialSummary={identitySummary}
            isReturnFlow={isReturnFlow}
            returnSessionId={returnSessionId}
          />
        </section>
      </div>

      {/* Dedicated PDPA Data Minimization Trust Strip */}
      <section
        className="kyc-trust-strip"
        aria-labelledby="kyc-pdpa-trust-heading"
      >
        <div className="kyc-trust-head">
          <div className="kyc-trust-title">
            <span className="kyc-trust-badge" aria-hidden="true">
              <Icon name="privacy" size={18} />
            </span>
            <div>
              <h2 id="kyc-pdpa-trust-heading">
                มาตรฐานคุ้มครองข้อมูลส่วนบุคคล (PDPA Data Minimization)
              </h2>
              <p>ตอบดีจัดเก็บเฉพาะผลการยืนยันที่จำเป็น ไม่เก็บเอกสารยืนยันตัวตนของคุณไว้ในระบบ</p>
            </div>
          </div>
          <Link href="/privacy" className="kyc-trust-link">
            <span>อ่านนโยบายความเป็นส่วนตัว</span>
            <Icon name="arrow" size={15} />
          </Link>
        </div>

        <ul className="kyc-trust-points">
          <li>
            <span className="kyc-trust-dot" aria-hidden="true">
              <Icon name="eye" size={16} />
            </span>
            <div>
              <strong>ไม่เก็บภาพบัตรประชาชน</strong>
              <p>ภาพบัตรและภาพใบหน้าใช้ประมวลผลชั่วคราวแล้วลบทันทีหลังตรวจสอบเสร็จสิ้น</p>
            </div>
          </li>
          <li>
            <span className="kyc-trust-dot" aria-hidden="true">
              <Icon name="kyc" size={16} />
            </span>
            <div>
              <strong>ไม่เก็บเลขบัตร 13 หลัก</strong>
              <p>ระบบไม่จัดเก็บเลขบัตรประชาชนหรือวันเกิดเต็มในฐานข้อมูลหรือบันทึกการทำงาน</p>
            </div>
          </li>
          <li>
            <span className="kyc-trust-dot" aria-hidden="true">
              <Icon name="privacy" size={16} />
            </span>
            <div>
              <strong>ตรวจเฉพาะอายุ 20 ปีขึ้นไปและรหัสป้องกันบัญชีซ้ำ</strong>
              <p>บันทึกเฉพาะสถานะผ่านเกณฑ์อายุและรหัสทางเดียว (Hash) เพื่อป้องกันการตอบซ้ำ</p>
            </div>
          </li>
        </ul>
      </section>

      {/* Bottom Action Footer */}
      <footer className="kyc-foot">
        <span>
          {allDone
            ? 'คุณดำเนินการครบทั้ง 2 ขั้นตอนแล้ว พร้อมตอบแบบสอบถามและรับรางวัลได้ทันที'
            : 'เมื่อตั้งค่าข้อมูลจับคู่และยืนยันตัวตนด้วยบัตรประชาชนครบทั้ง 2 ขั้นตอนแล้ว จะสามารถเริ่มตอบแบบสอบถามได้ทันที'}
        </span>
        <Link
          href={safeSurveyReturnPath && kycDone ? safeSurveyReturnPath : '/surveys'}
          className="kyc-foot-link"
        >
          {safeSurveyReturnPath && kycDone
            ? 'กลับไปทำแบบสอบถามต่อ →'
            : 'ดูรายการแบบสอบถาม →'}
        </Link>
      </footer>
    </div>
  );
}
