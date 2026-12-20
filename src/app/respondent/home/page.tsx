import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { calculateRespondentCompletion, evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
import { Icon, LoadError, TaskLink } from '@/components/profile-ui/WorkspaceUI';

export const dynamic = 'force-dynamic';

export default async function RespondentHomePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/respondent/home');

  const { data: profile, error } = await supabase.from('respondent_profiles')
    .select('display_alias,birth_year,age_confirmed_18_plus,gender,region,province,education_level,occupations,income_range,interests')
    .eq('user_id', user.id).maybeSingle();
  const age = evaluateSelfDeclaredAgeEligibility(profile?.birth_year, !!profile?.age_confirmed_18_plus);
  const completion = calculateRespondentCompletion(profile ?? {});

  return (
    <div className="space-y-6">
      <section className="td-feature">
        <h1>หาแบบสอบถามที่คุณสนใจ</h1>
        <p>ดูหัวข้อและเวลาที่ใช้ได้เมื่อมีรายการเผยแพร่ ตอนนี้ยังตอบผ่านเว็บไม่ได้</p>
        <Link className="td-primary" href="/respondent/surveys">ดูแบบสอบถาม <Icon name="arrow" /></Link>
      </section>
      <h2>ข้อมูลของคุณ</h2>
      <div className="td-panel !py-1">
        {error ? <LoadError label="ข้อมูลโปรไฟล์" /> : (
          <>
            {!age.eligible && (
              <TaskLink icon="kyc" title="ระบุปีเกิดและยืนยันอายุ" href="/onboarding/respondent">
                ผู้ตอบต้องมีอายุ {age.minimumAge} ปีขึ้นไป ยืนยันด้วยตัวเองได้โดยไม่ใช้บัตร
              </TaskLink>
            )}
            <TaskLink icon="profile" title="โปรไฟล์ผู้ตอบ" href="/respondent/profile">
              ข้อมูลจับคู่ (ไม่บังคับ) · กรอกแล้ว {completion.completedSteps} จาก {completion.totalSteps} ส่วน
            </TaskLink>
          </>
        )}
        <TaskLink icon="history" title="ประวัติการตอบ" href="/respondent/surveys#history">
          ดูรายการที่ผ่านมาและสถานะคำตอบ
        </TaskLink>
      </div>
    </div>
  );
}
