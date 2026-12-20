import { responseSandboxEnabled } from '@/modules/surveys/sandbox';
import { evaluateSelfDeclaredAgeEligibility } from '@/modules/profiles/completion';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { getAuthUser } from '@/features/auth/service';
import { LoadError } from '@/components/profile-ui/WorkspaceUI';
import { SurveyList } from './SurveyList';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';

export const dynamic = 'force-dynamic';

interface SurveyVersionItem {
  id: string;
  version_number: number;
  consent_content_snapshot: string;
  consent_version: string;
  estimated_minutes: number | null;
  reward_satang_snapshot: number | null;
  currency: string | null;
  status: string;
}

interface PublishedProjectRow {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  category: string;
  published_at: string | null;
  surveys: {
    id: string;
    start_at: string | null;
    end_at: string | null;
    survey_versions: SurveyVersionItem[];
  } | null;
}

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

export default async function UnifiedSurveysPage() {
  const sandbox = responseSandboxEnabled();
  const user = await getAuthUser();
  if (!user) redirect('/login?next=/surveys');

  let openSurveys: PublishedProjectRow[] = [];
  const adminClient = createSupabaseAdminClient();
  if (!adminClient) return <LoadError label="แบบสอบถาม" />;
  const [{ data: profile, error: profileError }, { data: projects, error }] =
    await Promise.all([
      adminClient
        .from('respondent_profiles')
        .select('birth_year, age_confirmed_18_plus, pseudonym_id')
        .eq('user_id', user.id)
        .maybeSingle(),
      adminClient
        .from('research_projects')
        .select(
          'id, owner_id, title, description, category, published_at, surveys(id, start_at, end_at, survey_versions(id, version_number, consent_version, consent_content_snapshot, estimated_minutes, reward_satang_snapshot, currency, status))',
        )
        .eq('status', 'PUBLISHED')
        .eq('surveys.survey_versions.status', 'PUBLISHED')
        .order('published_at', { ascending: false }),
    ]);

  if (error) return <LoadError label="แบบสอบถาม" />;
  const age = evaluateSelfDeclaredAgeEligibility(profile?.birth_year, !!profile?.age_confirmed_18_plus);
  openSurveys = ((projects ?? []) as unknown as PublishedProjectRow[])
    .filter(p => p.surveys?.survey_versions?.some(v => v.status === 'PUBLISHED'));


  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold">แบบสอบถามที่เผยแพร่</h1>
          <p className="mt-0.5 text-xs text-[var(--tb-text-secondary)]">
            {sandbox ? 'Sandbox สำหรับบัญชีทดสอบเท่านั้น ไม่มีรางวัลจริง' : 'ช่วงทดลอง ดูรายละเอียดได้ ยังส่งคำตอบหรือรับเงินจริงไม่ได้'}
          </p>
        </div>
        <Link
          href="/history"
          className="text-xs font-medium text-[var(--tb-brand-accent)] hover:underline"
        >
          ดูประวัติการตอบของคุณ →
        </Link>
      </div>

      <section className="td-panel space-y-2">
        <h2>ก่อนเริ่มตอบ</h2>
        <ul className="list-disc pl-5 space-y-2">
          <li>{profileError ? 'ตรวจข้อมูลโปรไฟล์ไม่ได้ ลองโหลดหน้าใหม่' :
            !profile?.pseudonym_id ? 'ยังขาดโปรไฟล์ผู้ตอบ' : 'มีโปรไฟล์ผู้ตอบแล้ว'}</li>
          <li>{profileError ? 'ยังตรวจเกณฑ์อายุไม่ได้' : age.eligible ? 'แจ้งอายุ 18 ปีขึ้นไปด้วยตนเองแล้ว' :
            age.estimatedAge !== null && age.estimatedAge < age.minimumAge
              ? 'อายุยังไม่ถึงเกณฑ์ 18 ปี' : 'ต้องระบุปีเกิดและรับรองอายุ 18 ปีขึ้นไป'}</li>
          <li>ยังไม่เปิด e-KYC จริง การแจ้งอายุและผล Mock ใช้แทนการตรวจตัวตนเพื่อป้องกันการตอบซ้ำไม่ได้</li>
        </ul>
        <div className="flex flex-wrap gap-x-5">
          <Link className="td-link" href="/onboarding?next=/surveys">ตรวจข้อมูลอายุ</Link>
          <Link className="td-link" href="/kyc?from=/surveys" prefetch={false}>ดูสถานะและขั้นตอน e-KYC →</Link>
        </div>
      </section>

      {openSurveys.length === 0 ? (
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
          <p className="text-sm font-medium">ยังไม่มีแบบสอบถามที่เผยแพร่</p>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            เมื่อมีรายการเผยแพร่ คุณจะดูรายละเอียดได้ที่นี่
          </p>
        </div>
      ) : (
        <SurveyList items={openSurveys.map(p => {
          const version = p.surveys?.survey_versions.filter(v => v.status === 'PUBLISHED')
            .sort((a, b) => b.version_number - a.version_number)[0];
          return {
            trial: sandbox && age.eligible && profile?.pseudonym_id && p.owner_id !== user.id && version && p.surveys
              ? { id: p.surveys.id, version: version.id } : null,
            id: p.id, title: p.title, description: p.description, category: categoryLabel(p.category),
            minutes: version?.estimated_minutes ?? null, reward: version?.reward_satang_snapshot ?? null,
            consent: version?.consent_content_snapshot ?? '', consentVersion: version?.consent_version ?? '',
            starts: p.surveys?.start_at ?? null, ends: p.surveys?.end_at ?? null,
            own: p.owner_id === user.id,
          };
        })} />
      )}
    </div>
  );
}
