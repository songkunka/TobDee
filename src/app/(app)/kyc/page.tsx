import { evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
import { identityNote } from '@/features/identity/status';
import { MockSession } from './MockSession';
import { sharedPath } from '@/lib/workspace';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getVerifiedViewer } from '@/features/auth/service';
import { getIdentityProviderStatus } from '@/features/identity/adapter';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';

export const dynamic = 'force-dynamic';

export default async function RespondentKycPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const viewer = await getVerifiedViewer();
  if (!viewer) redirect('/login?next=/respondent/kyc');
  const { supabase, user } = viewer;

  const [{ data: rp, error: profileError }, { data: identity, error: identityError }] = await Promise.all([
    supabase
      .from('respondent_profiles')
      .select('birth_year, age_confirmed_18_plus')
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

  const { canStartMock } = getIdentityProviderStatus();
  const age = evaluateSelfDeclaredAgeEligibility(rp?.birth_year, !!rp?.age_confirmed_18_plus);
  return (
    <div className="space-y-5">
      <h1>อายุและการยืนยันตัวตน</h1>
      <p>ก่อนเปิดให้ตอบ เราต้องตรวจเกณฑ์อายุ 18 ปีขึ้นไป และลดการตอบแบบสอบถามชุดเดิมซ้ำโดยคนเดียวกัน</p>
      <section className="td-panel space-y-3">
        <h2>1. อายุที่คุณแจ้งเอง</h2>
        {profileError ? <p role="alert">อ่านข้อมูลอายุไม่ได้ กรุณาโหลดหน้าใหม่</p> : (
          <>
            <StatusBadge label={age.eligible ? 'แจ้งอายุ 18+ ด้วยตนเอง' :
              age.estimatedAge !== null && age.estimatedAge < age.minimumAge ? 'ยังไม่ถึงเกณฑ์อายุ' : 'ข้อมูลอายุยังไม่ครบ'} />
            <p className="td-muted">ปีเกิดและคำรับรองของคุณใช้ตรวจอายุเบื้องต้นเท่านั้น ยังไม่ผ่านการตรวจจากผู้ให้บริการ</p>
            <Link href={sharedPath('/onboarding', from)} prefetch={false} className="td-link">ตรวจข้อมูลอายุในโปรไฟล์ →</Link>
          </>
        )}
      </section>
      <section className="td-panel space-y-3">
        <h2>2. ยืนยันตัวตนผ่านผู้ให้บริการ (e-KYC)</h2>
        <p>ยืนยันตัวตนผ่านผู้ให้บริการเพื่อเพิ่มความปลอดภัยและลดการตอบซ้ำ โดยไม่ต้องส่งรูปบัตรผ่านแบบสอบถาม</p>
        {identityError ? <p role="alert">อ่านสถานะเดิมไม่ได้ กรุณาโหลดหน้าใหม่</p> :
          <p className="td-muted">{identityNote(identity)}</p>}
        {canStartMock ? <MockSession /> : <p className="td-muted">คุณสามารถใช้งานด้วยข้อมูลอายุที่ยืนยันไว้ในโปรไฟล์ได้ทันที</p>}
      </section>
      <Link className="td-primary" href="/surveys">ดูรายการแบบสอบถาม</Link>
    </div>
  );
}
