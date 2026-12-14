import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function RespondentKycPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/respondent/kyc');

  const [{ data: rp }, { data: identity }] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select('birth_year, age_confirmed_18_plus, age_verification_source, is_18_plus_declared')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('provider, environment, status, verified_at, expires_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const kycConfig = getIdentityProviderStatus();
  const isAgeConfirmed = Boolean(rp?.age_confirmed_18_plus || rp?.is_18_plus_declared);
  const isVerified = identity?.status === 'verified';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">การยืนยันตัวตน (KYC &amp; อายุ 18+)</h1>
        <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
          สถานะการยืนยันอายุและการเชื่อมต่อผู้ให้บริการยืนยันตัวตน (แยกออกจากข้อมูลโปรไฟล์ที่ส่งให้ผู้วิจัย)
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* 18+ Self-declared Card */}
        <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">เกณฑ์อายุขั้นต่ำ (18+)</h2>
            <StatusBadge
              label={isAgeConfirmed ? 'ยืนยันอายุ 18+ แล้ว' : 'ยังไม่ระบุ'}
              tone={isAgeConfirmed ? 'accent' : 'warning'}
            />
          </div>
          <p className="text-xs leading-relaxed text-[var(--tb-text-secondary)]">
            {rp?.birth_year
              ? `ปีเกิดที่ระบุ: ค.ศ. ${rp.birth_year} (แหล่งที่มา: Self-declared)`
              : 'ยังไม่ได้ระบุปีเกิดในโปรไฟล์การจับคู่'}
          </p>
          <div>
            <Link
              href="/onboarding/respondent"
              className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
            >
              อัปเดตข้อมูลอายุในโปรไฟล์ →
            </Link>
          </div>
        </div>

        {/* e-KYC Provider Status Card */}
        <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">e-KYC Provider</h2>
            <StatusBadge
              label={identity?.status ?? 'unverified'}
              tone={isVerified ? 'success' : 'warning'}
            />
          </div>
          <p className="text-sm font-medium">{kycConfig.labelTh}</p>
          <p className="text-xs leading-relaxed text-[var(--tb-text-secondary)]">
            {kycConfig.descriptionTh}
          </p>
          {identity?.verified_at && (
            <p className="text-xs text-[var(--tb-text-secondary)]">
              ยืนยันเมื่อ: {new Date(identity.verified_at).toLocaleDateString('th-TH')}
            </p>
          )}
        </div>
      </div>

      {/* Privacy Notice */}
      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <h2 className="text-sm font-semibold">หลักการแยกตัวตน (Identity Vault Separation)</h2>
        <ul className="mt-2 space-y-1.5 text-xs text-[var(--tb-text-secondary)]">
          <li>• ระบบไม่รับและไม่เก็บเลขบัตรประชาชนหรือภาพถ่ายบัตรประชาชนดิบผ่านแบบฟอร์มทั่วไป</li>
          <li>• เก็บเฉพาะสถานะการยืนยันและเลขอ้างอิงที่แฮชแล้วใน schema แยกเฉพาะของระบบ</li>
          <li>• ผู้วิจัยจะเห็นเฉพาะ Pseudonymous ID และข้อมูลลักษณะประชากรเท่านั้น</li>
        </ul>
      </div>
    </div>
  );
}
