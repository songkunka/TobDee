import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';

export const dynamic = 'force-dynamic';

export default async function RespondentKycPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/respondent/kyc');

  const { data: profile, error } = await supabase.from('respondent_profiles')
    .select('birth_year, age_confirmed_18_plus').eq('user_id', user.id).maybeSingle();
  const age = evaluateSelfDeclaredAgeEligibility(profile?.birth_year, !!profile?.age_confirmed_18_plus);

  return (
    <div className="space-y-6">
      <h1>อายุและการยืนยันตัวตน</h1>
      {error ? <LoadError label="ข้อมูลอายุ" /> : (
        <section className="td-panel space-y-2">
          <h2>เกณฑ์อายุ {age.minimumAge} ปีขึ้นไป</h2>
          <p>{age.eligible ? 'ยืนยันอายุด้วยตัวเองแล้ว' : 'ยังไม่ผ่านเกณฑ์อายุหรือยังไม่ได้ยืนยันอายุ'}</p>
          {profile?.birth_year && <p className="td-muted">ปีเกิดที่ระบุ ค.ศ. {profile.birth_year}</p>}
          <Link className="td-link" href="/onboarding/respondent">แก้ไขข้อมูลอายุ</Link>
        </section>
      )}
      <section className="td-panel space-y-2">
        <h2>การยืนยันตัวตนด้วยบัตรประชาชน (Mock)</h2>
        <p>ยังไม่เปิดใช้งาน e-KYC จริง ขณะนี้ไม่ต้องส่งเลขบัตรหรือรูปบัตรประชาชน</p>
        <p className="td-muted">การระบุอายุด้วยตัวเองเป็นคนละขั้นตอนกับการยืนยันตัวตนที่วางแผนไว้เพื่อลดการตอบซ้ำในแบบสอบถามชุดเดิม</p>
      </section>
    </div>
  );
}
