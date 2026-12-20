import { redirect } from 'next/navigation';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { Empty, LoadError } from '@/components/profile-ui/WorkspaceUI';
import { StatusBadge } from '@/components/profile-ui/StatusBadge';
import { SurveyList } from './SurveyList';

export const dynamic = 'force-dynamic';

const statusLabels: Record<string, string> = {
  STARTED: 'เริ่มแล้ว', EXPIRED: 'หมดเวลา', SUBMITTED: 'ส่งแล้ว', PENDING_REVIEW: 'รอตรวจ',
  UNDER_REVIEW: 'กำลังตรวจ', APPROVED: 'ผ่านการตรวจ', REJECTED_APPEALABLE: 'ไม่ผ่าน · ยื่นอุทธรณ์ได้',
  APPEAL_OPEN: 'กำลังพิจารณาอุทธรณ์', REJECTED_FINAL: 'ไม่ผ่านการตรวจ', WITHDRAWN: 'ถอนคำตอบแล้ว',
};

interface SurveyVersionItem {
  id: string;
  version_number: number;
  estimated_minutes: number | null;
  reward_satang_snapshot: number | null;
  currency: string | null;
  status: string;
}

interface PublishedProjectRow {
  id: string;
  title: string;
  description: string | null;
  category: string;
  published_at: string | null;
  surveys: {
    id: string;
    survey_versions: SurveyVersionItem[];
  } | null;
}

export default async function RespondentSurveysPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/respondent/surveys');

  const { data: rp, error: profileError } = await supabase
    .from('respondent_profiles')
    .select('pseudonym_id')
    .eq('user_id', user.id)
    .maybeSingle();

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return <LoadError label="แบบสอบถามและประวัติ" />;

  const { data: projects, error } = await adminClient
    .from('research_projects')
    .select('id, title, description, category, published_at, surveys(id, survey_versions(id, version_number, estimated_minutes, reward_satang_snapshot, currency, status))')
    .eq('status', 'PUBLISHED')
    .order('published_at', { ascending: false });

  const history = rp?.pseudonym_id ? await adminClient
    .from('survey_responses')
    .select('id, survey_id, status, created_at')
    .eq('pseudonym_id', rp.pseudonym_id)
    .order('created_at', { ascending: false })
    .limit(20) : null;

  // Match the published version used by the start endpoint. Never send drafts to the client.
  const items = ((projects ?? []) as unknown as PublishedProjectRow[]).flatMap(project => {
    const survey = project.surveys;
    const version = survey?.survey_versions?.filter(v => v.status === 'PUBLISHED')
      .sort((a, b) => b.version_number - a.version_number)[0];
    if (!survey || !version) return [];
    return [{
      id: survey.id, title: project.title, description: project.description, category: project.category,
      minutes: version.estimated_minutes, reward: version.reward_satang_snapshot,
    }];
  });
  const responses = history?.data ?? [];

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <div className="td-row">
          <h1>แบบสอบถาม</h1>
          <a className="td-link" href="#history">ประวัติการตอบ</a>
        </div>
        {error ? <LoadError label="รายการแบบสอบถาม" /> : items.length
          ? <SurveyList items={items} />
          : <Empty icon="surveys" title="ยังไม่มีแบบสอบถามที่เผยแพร่">
              เมื่อมีแบบสอบถามใหม่ คุณจะดูรายละเอียดได้ที่นี่
            </Empty>}
      </section>
      <section className="space-y-4 scroll-mt-6" id="history" tabIndex={-1}>
        <h2>ประวัติการตอบล่าสุด</h2>
        {profileError || history?.error ? <LoadError label="ประวัติการตอบ" /> : !responses.length
          ? <p className="td-muted">ยังไม่มีประวัติการตอบแบบสอบถาม</p>
          : <ul className="td-panel td-divided !py-1">
              {responses.map(item => (
                <li key={item.id} className="td-row py-4">
                  <div>
                    <strong>{items.find(s => s.id === item.survey_id)?.title ?? 'แบบสอบถาม #' + item.survey_id.slice(0, 8)}</strong>
                    <p className="td-muted">{new Date(item.created_at).toLocaleDateString('th-TH')}</p>
                  </div>
                  <StatusBadge label={statusLabels[item.status] ?? item.status} />
                </li>
              ))}
            </ul>}
      </section>
    </div>
  );
}
