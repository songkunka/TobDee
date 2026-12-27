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
  STARTED: 'เริ่มแล้ว',
  SUBMITTED: 'ส่งแล้ว',
  PENDING_REVIEW: 'รอตรวจ',
  UNDER_REVIEW: 'กำลังตรวจ',
  APPROVED: 'ผ่านแล้ว',
  REJECTED_APPEALABLE: 'ยื่นอุทธรณ์ได้',
  APPEAL_OPEN: 'อยู่ระหว่างอุทธรณ์',
  REJECTED_FINAL: 'ไม่ผ่าน',
  WITHDRAWN: 'ถอนแล้ว',
  EXPIRED: 'หมดเวลา',
};

function historyTone(status: string): 'approved' | 'pending' | 'appeal' | 'neutral' {
  if (status === 'APPROVED') return 'approved';
  if (status === 'SUBMITTED' || status === 'PENDING_REVIEW' || status === 'UNDER_REVIEW') {
    return 'pending';
  }
  if (status === 'REJECTED_APPEALABLE' || status === 'APPEAL_OPEN') return 'appeal';
  return 'neutral';
}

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
    supabase
      .from('respondent_profiles')
      .select(
        'pseudonym_id, display_alias, age_confirmed_18_plus, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    adminClient
      ?.from('research_projects')
      .select(
        'id, title, category, surveys!inner(survey_versions!inner(estimated_minutes, reward_satang_snapshot))',
        { count: 'exact' },
      )
      .eq('status', 'PUBLISHED')
      .neq('owner_id', ctx.userId)
      .eq('surveys.survey_versions.status', 'PUBLISHED')
      .or('start_at.is.null,start_at.lte.' + now.toISOString(), {
        referencedTable: 'surveys',
      })
      .or('end_at.is.null,end_at.gt.' + now.toISOString(), {
        referencedTable: 'surveys',
      })
      .order('published_at', { ascending: false })
      .limit(5),
    adminClient
      ?.from('ledger_accounts')
      .select('id')
      .eq('account_type', 'respondent_available')
      .eq('owner_type', 'user')
      .eq('owner_id', ctx.userId)
      .maybeSingle(),
  ]);
  const rp = profile.data;
  const [history, ledger] = await Promise.all([
    rp?.pseudonym_id
      ? adminClient
          ?.from('survey_responses')
          .select(
            'id, status, started_at, survey_versions(reward_satang_snapshot), surveys(research_projects(title))',
            { count: 'exact' },
          )
          .eq('pseudonym_id', rp.pseudonym_id)
          .order('started_at', { ascending: false })
          .limit(4)
      : null,
    wallet?.data
      ? adminClient
          ?.from('ledger_entries')
          .select('direction, amount_satang, created_at', { count: 'exact' })
          .eq('account_id', wallet.data.id)
      : null,
  ]);
  const entries = ledger?.data ?? [];
  const walletError =
    !wallet ||
    wallet.error ||
    ledger?.error ||
    (ledger?.count != null && ledger.count !== entries.length);
  const historyError = !adminClient || profile.error || history?.error;
  const balance = entries.reduce(
    (sum, entry) =>
      sum + Number(entry.amount_satang) * (entry.direction === 'CREDIT' ? 1 : -1),
    0,
  );
  const completion = calculateRespondentCompletion(rp ?? {});
  const unavailable = 'โหลดข้อมูลไม่ได้ กรุณาลองใหม่อีกครั้ง';

  return (
    <div className="db-grid">
      {/* Top Wallet Hero + 7-Day Activity / Actionable Empty State */}
      <section className="db-wallet">
        <div className="db-wallet-balance">
          <h2>ยอดในกระเป๋าเงิน</h2>
          <strong>
            {walletError
              ? '—'
              : '฿' +
                (balance / 100).toLocaleString('th-TH', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
          </strong>
          <Link href="/wallet" className="db-wallet-link">
            <span>เปิดกระเป๋าเงิน</span>
            <Icon name="arrow" size={16} />
          </Link>
        </div>
        {walletError ? (
          <p className="db-wallet-error">{unavailable}</p>
        ) : (
          <RewardChart now={now} entries={entries} />
        )}
      </section>

      {/* Quick Counts */}
      <div className="db-counts">
        <Link href="/surveys">
          <Icon name="surveys" size={18} />
          <span>เปิดรับอยู่</span>
          <strong>{projects?.count ?? '—'}</strong>
          <span>ชุด</span>
        </Link>
        <Link href="/history">
          <Icon name="history" size={18} />
          <span>เข้าร่วมแล้ว</span>
          <strong>{historyError ? '—' : history?.count ?? 0}</strong>
          <span>ชุด</span>
        </Link>
      </div>

      {/* Matching Profile Progress Card (when < 100%) */}
      {!profile.error && completion.percent < 100 && (
        <section className="db-profile-card" aria-label="ความคืบหน้าข้อมูลจับคู่แบบสอบถาม">
          <div className="db-profile-art" aria-hidden="true">
            <DeeDee pose="point" placement="inline" />
          </div>
          <div className="db-profile-copy">
            <div className="db-profile-head">
              <strong>ตั้งค่าข้อมูลจับคู่แบบสอบถาม</strong>
              <span className="db-profile-pct">ครบแล้ว {completion.percent}%</span>
            </div>
            <div className="db-profile-bar" aria-hidden="true">
              <span
                className="db-profile-bar-fill"
                style={{
                  transform: `scaleX(${Math.min(1, Math.max(0, completion.percent / 100))})`,
                }}
              />
            </div>
          </div>
          <Link href="/onboarding" className="db-profile-cta">
            <span>ตั้งค่าต่อ</span>
            <Icon name="arrow" size={15} />
          </Link>
        </section>
      )}

      {/* Actionable Latest Surveys Panel */}
      <section className="db-panel">
        <div className="db-heading">
          <h2>แบบสอบถามล่าสุด</h2>
          <Link href="/surveys">ดูทั้งหมด →</Link>
        </div>
        {!projects || projects.error ? (
          <p className="db-empty-copy">{unavailable}</p>
        ) : !projects.data?.length ? (
          <div className="db-empty-state">
            <p className="db-empty-copy">ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้</p>
            <Link
              href={!profile.error && completion.percent < 100 ? '/onboarding' : '/surveys'}
              className="db-empty-link"
            >
              {!profile.error && completion.percent < 100
                ? 'ตั้งค่าข้อมูลจับคู่เพื่อเพิ่มโอกาสรับแบบสอบถาม →'
                : 'ไปหน้ารายการแบบสอบถาม →'}
            </Link>
          </div>
        ) : (
          projects.data.map((project) => {
            const survey = Array.isArray(project.surveys)
              ? project.surveys[0]
              : project.surveys;
            const version = survey?.survey_versions?.[0];
            const art = illustration(project.title, project.category);
            return (
              <Link
                key={project.id}
                className="db-survey"
                href={'/surveys#survey-' + project.id}
              >
                <span
                  aria-hidden="true"
                  className="db-art"
                  style={
                    art
                      ? { backgroundImage: 'url(/dashboard/' + art + '.svg)' }
                      : undefined
                  }
                >
                  {!art && <Icon name="surveys" />}
                </span>
                <span className="db-title">
                  <b>{project.title}</b>
                  <small className="db-survey-meta">
                    <span>{categoryLabel(project.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="db-time">
                      <Icon name="clock" size={14} />
                      {version?.estimated_minutes != null
                        ? `${version.estimated_minutes} นาที`
                        : 'ไม่ระบุเวลา'}
                    </span>
                  </small>
                </span>
                <b className="db-price">
                  {version?.reward_satang_snapshot != null
                    ? '฿' + (version.reward_satang_snapshot / 100).toFixed(2)
                    : '—'}
                </b>
                <span className="db-start-pill">
                  <span>เริ่มตอบ</span>
                  <Icon name="arrow" size={14} />
                </span>
              </Link>
            );
          })
        )}
      </section>

      {/* Recent History Panel */}
      <section className="db-panel">
        <div className="db-heading">
          <h2>ประวัติล่าสุด</h2>
          <Link href="/history">ดูทั้งหมด →</Link>
        </div>
        {historyError ? (
          <p className="db-empty-copy">{unavailable}</p>
        ) : !history?.data?.length ? (
          <p className="db-empty-copy">ยังไม่มีประวัติการตอบแบบสอบถาม</p>
        ) : (
          history.data.map((item) => {
            const survey = Array.isArray(item.surveys)
              ? item.surveys[0]
              : item.surveys;
            const project = Array.isArray(survey?.research_projects)
              ? survey.research_projects[0]
              : survey?.research_projects;
            const version = Array.isArray(item.survey_versions)
              ? item.survey_versions[0]
              : item.survey_versions;
            return (
              <div className="db-history" key={item.id}>
                <b>{project?.title ?? 'แบบสอบถาม'}</b>
                <div className="db-history-meta">
                  <span className="db-history-left">
                    <small>
                      {new Date(item.started_at).toLocaleDateString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                        year: '2-digit',
                        timeZone: 'Asia/Bangkok',
                      })}
                    </small>
                    <span
                      className="db-history-status"
                      data-tone={historyTone(item.status)}
                    >
                      {labels[item.status] ?? item.status}
                    </span>
                  </span>
                  {version?.reward_satang_snapshot != null && (
                    <b
                      className="db-history-reward"
                      title="รางวัลที่กำหนดไว้สำหรับแบบสอบถาม"
                    >
                      ฿{(version.reward_satang_snapshot / 100).toFixed(2)}
                    </b>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
