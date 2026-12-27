import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { getVerifiedViewer } from '@/features/auth/service';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { sharedPath } from '@/lib/workspace';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';
import { IdentityVerificationCard } from './IdentityVerificationCard';
import './kyc.css';

export const dynamic = 'force-dynamic';

function ProfileSetupVisual({ done }: { done: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 120" fill="none">
      <rect x="26" y="14" width="166" height="92" rx="14" fill="#ffffff" stroke="var(--td-line)" strokeWidth="1.6" />
      <circle cx="62" cy="52" r="16" fill="var(--td-tint)" />
      <circle cx="62" cy="48" r="5.5" fill="var(--td-emerald)" />
      <path d="M51 62c2.2-4.6 6-6.5 11-6.5s8.8 1.9 11 6.5" stroke="var(--td-emerald)" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="90" y="37" width="74" height="7" rx="3.5" fill="var(--td-ink)" />
      <rect x="90" y="51" width="54" height="5.5" rx="2.75" fill="#98a4be" />
      <rect x="46" y="79" width="44" height="14" rx="7" fill="var(--td-tint)" />
      <rect x="97" y="79" width="54" height="14" rx="7" fill="#e3f6ef" />
      <circle cx="196" cy="78" r="22" fill={done ? 'var(--td-emerald)' : 'var(--td-navy)'} stroke="#ffffff" strokeWidth="4" />
      {done ? (
        <path d="M188.5 78.2l5 5 10-10.2" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M196 70v8l5 3" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

function IdCardVisual({ done }: { done: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 120" fill="none">
      <rect x="20" y="16" width="168" height="88" rx="14" fill="#ffffff" stroke="var(--td-line)" strokeWidth="1.6" />
      <rect x="20" y="16" width="168" height="20" rx="14" fill="var(--td-tint)" />
      <rect x="20" y="26" width="168" height="10" fill="var(--td-tint)" />
      <rect x="34" y="23" width="58" height="5.5" rx="2.75" fill="var(--td-emerald)" fillOpacity="0.7" />
      <rect x="34" y="46" width="40" height="44" rx="8" fill="#e6f5ef" />
      <circle cx="54" cy="61" r="8.5" fill="var(--td-emerald)" />
      <path d="M41 85c2.2-6.2 6.8-9 13-9s10.8 2.8 13 9" fill="var(--td-emerald)" />
      <rect x="86" y="50" width="76" height="6.5" rx="3.25" fill="var(--td-ink)" />
      <rect x="86" y="64" width="56" height="5.5" rx="2.75" fill="#98a4be" />
      <rect x="86" y="76" width="66" height="5.5" rx="2.75" fill="#c5cde0" />
      <path
        d="M198 44l18 6.8v14.5c0 11.4-7.6 21-18 24.8-10.4-3.8-18-13.4-18-24.8V50.8L198 44Z"
        fill={done ? 'var(--td-emerald)' : 'var(--td-navy)'}
        stroke="#ffffff"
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

export default async function RespondentKycPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const { from } = await searchParams;
  const viewer = await getVerifiedViewer();
  if (!viewer) redirect('/login?next=/kyc');
  const { supabase, user } = viewer;

  const [{ data: rp }, { data: identity }] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select(
        'display_alias, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status, expires_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const { readiness } = getIdentityProviderStatus();
  const completion = calculateRespondentCompletion(rp ?? {});
  const profileDone = completion.percent === 100;

  const identityExpired = identity?.expires_at
    ? Date.parse(identity.expires_at) <= Date.now()
    : false;
  const kycStatus = identityExpired ? 'expired' : (identity?.status ?? 'unverified');
  const kycPending = kycStatus === 'pending' || kycStatus === 'manual_review';
  const kycDone = false;

  const doneCount = Number(profileDone) + Number(kycDone);
  const allDone = doneCount === 2;

  return (
    <div className="kyc-view">
      <header className="kyc-head">
        <div>
          <h1>สถานะการยืนยันตัวตน</h1>
          <p>ทำครบทั้ง 2 ขั้นตอนเพื่อเริ่มตอบแบบสอบถาม โดยสามารถเลือกทำขั้นตอนใดก่อนก็ได้</p>
        </div>
        <span className={allDone ? 'kyc-progress-pill kyc-progress-pill-done' : 'kyc-progress-pill'}>
          ความคืบหน้า <strong>{doneCount}/2 ขั้นตอน</strong>
        </span>
      </header>

      <div className="kyc-two">
        {/* Part 1: Profile Setup */}
        <section className={profileDone ? 'kyc-option-card kyc-option-done' : 'kyc-option-card'}>
          <div className="kyc-option-top">
            <span className="kyc-step-tag">ส่วนที่ 1</span>
            <span className={profileDone ? 'kyc-status kyc-status-done' : 'kyc-status kyc-status-todo'}>
              {profileDone ? '✓ เสร็จแล้ว' : completion.percent > 0 ? `กรอกแล้ว ${completion.percent}%` : 'ยังไม่เริ่ม'}
            </span>
          </div>

          <div className="kyc-visual">
            <ProfileSetupVisual done={profileDone} />
          </div>

          <div className="kyc-body">
            <h2>การตั้งค่าข้อมูลจับคู่แบบสอบถาม</h2>
            <p>
              กรอกข้อมูลพื้นฐานและความสนใจให้ครบ เพื่อจับคู่แบบสอบถามที่เหมาะกับคุณได้อย่างแม่นยำ
            </p>
          </div>

          <div className="kyc-action">
            <Link
              href={sharedPath('/onboarding', from)}
              prefetch={false}
              className={profileDone ? 'kyc-btn-secondary' : 'kyc-btn-primary'}
            >
              <span>{profileDone ? 'แก้ไขข้อมูลจับคู่แบบสอบถาม' : 'ไปตั้งค่าข้อมูลจับคู่แบบสอบถาม'}</span>
              <Icon name="arrow" size={17} />
            </Link>
          </div>
        </section>

        {/* Part 2: National ID Verification (e-KYC) */}
        <section className={kycDone ? 'kyc-option-card kyc-option-done' : 'kyc-option-card'}>
          <div className="kyc-option-top">
            <span className="kyc-step-tag">ส่วนที่ 2</span>
            <span className={kycDone ? 'kyc-status kyc-status-done' : 'kyc-status kyc-status-todo'}>
              {kycDone ? '✓ ยืนยันแล้ว' : kycPending ? 'รอตรวจสอบ' : 'ยังไม่ได้ยืนยัน'}
            </span>
          </div>

          <div className="kyc-visual">
            <IdCardVisual done={kycDone} />
          </div>

          <div className="kyc-body">
            <h2>ยืนยันตัวตนด้วยบัตรประชาชน</h2>
            <p>
              ยืนยันตัวตนผ่านระบบ e-KYC เพื่อป้องกันการตอบซ้ำและตรวจสอบความถูกต้องของอายุตามข้อมูลบัญชี
            </p>
          </div>

          <IdentityVerificationCard
            readiness={readiness}
            currentStatus={kycStatus}
          />
        </section>
      </div>

      <footer className="kyc-foot">
        <span>
          {allDone
            ? 'คุณดำเนินการครบทั้ง 2 ขั้นตอนแล้ว สามารถเริ่มตอบแบบสอบถามได้ทันที'
            : 'เมื่อทำครบทั้งการตั้งค่าข้อมูลจับคู่แบบสอบถามและยืนยันตัวตนด้วยบัตรประชาชนแล้ว จะสามารถเริ่มตอบแบบสอบถามได้ทันที'}
        </span>
        <Link href="/surveys" className="kyc-foot-link">
          ดูรายการแบบสอบถาม →
        </Link>
      </footer>
    </div>
  );
}
