import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { calculateResearcherCompletion } from '@/modules/profiles/completion';
import { Icon, LoadError, TaskLink } from '@/components/profile-ui/WorkspaceUI';

export const dynamic = 'force-dynamic';

export default async function ResearcherHomePage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/researcher/home');

  const { data: profile, error } = await supabase.from('researcher_profiles')
    .select('display_name, researcher_type, institution_name, research_categories, bio')
    .eq('user_id', user.id).maybeSingle();
  const completion = calculateResearcherCompletion(profile ?? {});

  return (
    <div className="space-y-6">
      <section className="td-feature">
        <h1>พื้นที่เก็บข้อมูล</h1>
        <p>ดูแบบสอบถามและสถานะโครงการของคุณ การสร้างแบบสอบถามใหม่บนเว็บยังอยู่ระหว่างพัฒนา</p>
        <Link className="td-primary" href="/researcher/projects">ดูโครงการของฉัน <Icon name="arrow" /></Link>
      </section>
      <h2>เตรียมเก็บข้อมูล</h2>
      {error && <LoadError label="โปรไฟล์" />}
      <div className="td-panel !py-1">
        <TaskLink icon="profile" href="/researcher/profile" title="โปรไฟล์ผู้เก็บข้อมูล">
          {!error && <>ระบุแล้ว {completion.completedSteps} จาก {completion.totalSteps} ส่วน</>}
        </TaskLink>
        <TaskLink icon="create" href="/researcher/projects#create" title="เตรียมสร้างแบบสอบถาม">
          ดูสิ่งที่ต้องเตรียมระหว่างรอเปิดให้สร้าง
        </TaskLink>
      </div>
    </div>
  );
}
