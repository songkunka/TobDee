import { DeeDee } from '@/components/brand/DeeDee';
import { illustration } from '@/components/surveys/illustration';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { RewardChart } from './RewardChart';
import './dashboard.css';
import { getVerifiedViewer } from '@/features/auth/service';
import { calculateRespondentCompletion } from '@/modules/profiles/completion';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

const labels: Record<string, string> = {
  STARTED: 'เริ่มแล้ว', SUBMITTED: 'ส่งแล้ว', PENDING_REVIEW: 'รอตรวจ', UNDER_REVIEW: 'กำลังตรวจ',
  APPROVED: 'ผ่านแล้ว', REJECTED_APPEALABLE: 'ยื่นอุทธรณ์ได้', APPEAL_OPEN: 'อยู่ระหว่างอุทธรณ์',
  REJECTED_FINAL: 'ไม่ผ่าน', WITHDRAWN: 'ถอนแล้ว', EXPIRED: 'หมดเวลา',
};

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function DashboardPage() {
  const ctx = await getVerifiedViewer();
  if (!ctx) redirect('/login?next=/dashboard');

  const { supabase } = ctx;
  const adminClient = createSupabaseAdminClient();

  const now = new Date();
  const [profile, projects, wallet] = await Promise.all([
    supabase.from('respondent_profiles')
      .select('pseudonym_id, display_alias, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests')
      .eq('user_id', ctx.userId).maybeSingle(),
    adminClient?.from('research_projects')
      .select('id, title, category, surveys!inner(survey_versions!inner(estimated_minutes, reward_satang_snapshot))', { count: 'exact' })
      .eq('status', 'PUBLISHED').neq('owner_id', ctx.userId)
      .eq('surveys.survey_versions.status', 'PUBLISHED')
      .or('start_at.is.null,start_at.lte.' + now.toISOString(), { referencedTable: 'surveys' })
      .or('end_at.is.null,end_at.gt.' + now.toISOString(), { referencedTable: 'surveys' })
      .order('published_at', { ascending: false }).limit(5),
    adminClient?.from('ledger_accounts').select('id')
      .eq('account_type', 'respondent_available').eq('owner_type', 'user')
      .eq('owner_id', ctx.userId).maybeSingle(),
  ]);
  const rp = profile.data;
  const [history, ledger] = await Promise.all([
    rp?.pseudonym_id ? adminClient?.from('survey_responses')
      .select('id, status, started_at, survey_versions(reward_satang_snapshot), surveys(research_projects(title))', { count: 'exact' })
      .eq('pseudonym_id', rp.pseudonym_id).order('started_at', { ascending: false }).limit(4) : null,
    wallet?.data ? adminClient?.from('ledger_entries')
      .select('direction, amount_satang, created_at', { count: 'exact' }).eq('account_id', wallet.data.id) : null,
  ]);
  const entries = ledger?.data ?? [];
  const walletError = !wallet || wallet.error || ledger?.error || (ledger?.count != null && ledger.count !== entries.length);
  const historyError = !adminClient || profile.error || history?.error;
  const balance = entries.reduce((sum, entry) =>
    sum + Number(entry.amount_satang) * (entry.direction === 'CREDIT' ? 1 : -1), 0);
  const completion = calculateRespondentCompletion(rp ?? {});
  const unavailable = 'โหลดข้อมูลไม่ได้ กรุณาลองใหม่อีกครั้ง';

  return (
    <div className="db-grid">
      <section className="db-wallet">
        <div>
          <h2>ยอดในกระเป๋าเงิน</h2>
          <strong>{walletError ? '—' : '฿' + (balance / 100).toFixed(2)}</strong>
          <Link href="/wallet">เปิดกระเป๋าเงิน <Icon name="arrow" size={16} /></Link>
        </div>
        {walletError ? <p>{unavailable}</p> : <RewardChart now={now} entries={entries} />}
      </section>
      <div className="db-counts">
        <Link href="/surveys"><Icon name="surveys" size={18} />เปิดรับอยู่
          <strong>{projects?.count ?? '—'}</strong> ชุด</Link>
        <Link href="/history"><Icon name="history" size={18} />เข้าร่วมแล้ว
          <strong>{historyError ? '—' : history?.count ?? 0}</strong> ชุด</Link>
      </div>
      {!profile.error && completion.percent < 100 && (
        <Link className="db-complete" href="/onboarding">
          เติมโปรไฟล์เพื่อจับคู่แบบสอบถาม · ครบแล้ว {completion.percent}% →
          <DeeDee pose="point" placement="prompt" />
        </Link>
      )}
      <section className="db-panel">
        <div className="db-heading"><h2>แบบสอบถามล่าสุด</h2><Link href="/surveys">ดูทั้งหมด →</Link></div>
        {!projects || projects.error ? <p>{unavailable}</p> : !projects.data?.length ?
          <p>ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้</p> : projects.data.map(project => {
            const survey = Array.isArray(project.surveys) ? project.surveys[0] : project.surveys;
            const version = survey?.survey_versions?.[0];
            const art = illustration(project.title, project.category);
            return (
              <Link key={project.id} className="db-survey" href={'/surveys#survey-' + project.id}>
                <span aria-hidden="true" className="db-art" style={art ? { backgroundImage: 'url(/dashboard/' + art + '.svg)' } : undefined}>
                  {!art && <Icon name="surveys" />}
                </span>
                <span className="db-title"><b>{project.title}</b><small>{categoryLabel(project.category)}</small></span>
                <span className="db-time"><Icon name="clock" size={15} />{version?.estimated_minutes != null ? version.estimated_minutes + ' นาที' : 'ไม่ระบุ'}</span>
                <b className="db-price">{version?.reward_satang_snapshot != null ? '฿' + (version.reward_satang_snapshot / 100).toFixed(2) : '—'}</b>
                <Icon name="chevron" size={15} />
              </Link>
            );
          })}
      </section>
      <section className="db-panel">
        <div className="db-heading"><h2>ประวัติล่าสุด</h2><Link href="/history">ดูทั้งหมด →</Link></div>
        {historyError ? <p>{unavailable}</p> : !history?.data?.length ? <p>ยังไม่มีประวัติการตอบแบบสอบถาม</p> :
          history.data.map(item => {
            const survey = Array.isArray(item.surveys) ? item.surveys[0] : item.surveys;
            const project = Array.isArray(survey?.research_projects) ? survey.research_projects[0] : survey?.research_projects;
            const version = Array.isArray(item.survey_versions) ? item.survey_versions[0] : item.survey_versions;
            return <div className="db-history" key={item.id}>
              <b>{project?.title ?? 'แบบสอบถาม'}</b>
              <div><small>{new Date(item.started_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Asia/Bangkok' })} · {labels[item.status] ?? item.status}</small>
                {version?.reward_satang_snapshot != null && <b title="รางวัลที่กำหนดไว้สำหรับแบบสอบถาม">฿{version.reward_satang_snapshot / 100}</b>}
              </div>
            </div>;
          })}
      </section>
    </div>
  );
}
