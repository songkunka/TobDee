import Link from 'next/link';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getVerifiedViewer } from '@/features/auth/service';
import { createSupabaseAdminClient } from '@/lib/supabase/v1';
import { evaluateSurveyKycGate } from '@/modules/identity/gate';
import {
  calculateRespondentCompletion,
  evaluateAgeRecordStatus,
} from '@/modules/profiles/completion';
import { RESEARCH_CATEGORY_OPTIONS } from '@/modules/profiles/options';
import { responseSandboxEnabled } from '@/modules/surveys/sandbox';
import type { Attempt } from '@/modules/surveys/response-flow';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { FullScreenSurveyClient } from '@/components/surveys/FullScreenSurveyClient';
import '@/components/surveys/collector-pages.css';
import '@/components/surveys/survey-runner.css';

export const dynamic = 'force-dynamic';

const uuidSchema = z.string().uuid();

function categoryLabel(category: string) {
  return (
    RESEARCH_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ??
    category
  );
}

function UnavailableView({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="sr-shell">
      <header className="sr-topbar">
        <div className="sr-topbar-inner">
          <div className="sr-topbar-left">
            <Link href="/surveys" className="sr-exit-btn">
              ← กลับไปหน้าแบบสอบถาม
            </Link>
            <BrandLogo variant="symbol" className="h-7 w-7 shrink-0 object-contain" />
          </div>
        </div>
      </header>
      <main className="sr-main">
        <section className="sr-card sr-status-card">
          <h1>{title}</h1>
          <p>{body}</p>
          <div className="sr-status-actions">
            <Link href="/surveys" className="cp-btn-primary">
              กลับไปเลือกแบบสอบถาม
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

export default async function FullScreenSurveyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getVerifiedViewer();
  if (!ctx) {
    redirect(`/login?next=/surveys/${encodeURIComponent(id)}`);
  }

  if (!uuidSchema.safeParse(id).success) {
    return (
      <UnavailableView
        title="ไม่พบแบบสอบถามที่ระบุ"
        body="ลิงก์แบบสอบถามอาจไม่ถูกต้องหรือถูกปิดไปแล้ว"
      />
    );
  }

  const adminClient = createSupabaseAdminClient();
  if (!adminClient) {
    return (
      <UnavailableView
        title="ไม่สามารถโหลดแบบสอบถามได้ในขณะนี้"
        body="กรุณาลองใหม่อีกครั้งภายหลัง"
      />
    );
  }

  // Support both projectId (/surveys/<projectId>) and logical surveyId (/surveys/<surveyId>).
  const { data: projectById } = await adminClient
    .from('research_projects')
    .select(
      'id, owner_id, title, description, category, institution_name, status, surveys(id, start_at, end_at, survey_versions(id, version_number, consent_version, consent_content_snapshot, estimated_minutes, reward_satang_snapshot, status))',
    )
    .eq('id', id)
    .maybeSingle();

  let project = projectById;
  if (!project) {
    const { data: surveyRow } = await adminClient
      .from('surveys')
      .select('project_id')
      .eq('id', id)
      .maybeSingle();
    if (surveyRow?.project_id) {
      const { data: fallbackProject } = await adminClient
        .from('research_projects')
        .select(
          'id, owner_id, title, description, category, institution_name, status, surveys(id, start_at, end_at, survey_versions(id, version_number, consent_version, consent_content_snapshot, estimated_minutes, reward_satang_snapshot, status))',
        )
        .eq('id', surveyRow.project_id)
        .maybeSingle();
      project = fallbackProject;
    }
  }

  if (!project) {
    return (
      <UnavailableView
        title="ไม่พบแบบสอบถามนี้"
        body="แบบสอบถามอาจถูกลบหรือยังไม่ได้เปิดเผยแพร่"
      />
    );
  }

  if (project.owner_id === ctx.userId) {
    return (
      <UnavailableView
        title="ไม่สามารถตอบแบบสอบถามของบัญชีตนเองได้"
        body="เพื่อความถูกต้องและเป็นกลางของงานวิจัย เจ้าของโครงการไม่สามารถเข้าร่วมตอบแบบสอบถามของตนเองได้"
      />
    );
  }

  if (project.status !== 'PUBLISHED') {
    return (
      <UnavailableView
        title={
          project.status === 'PAUSED'
            ? 'แบบสอบถามนี้พักรับคำตอบชั่วคราว'
            : 'แบบสอบถามนี้ปิดรับคำตอบแล้ว'
        }
        body="คุณสามารถกลับไปเลือกตอบแบบสอบถามอื่นที่กำลังเปิดรับอยู่ในขณะนี้ได้ทันที"
      />
    );
  }

  const surveyRel = Array.isArray(project.surveys)
    ? project.surveys[0]
    : project.surveys;
  const rawVersions = Array.isArray(surveyRel?.survey_versions)
    ? surveyRel.survey_versions
    : [];
  const publishedVersion = [...rawVersions]
    .filter((v) => v.status === 'PUBLISHED')
    .sort((a, b) => Number(b.version_number ?? 0) - Number(a.version_number ?? 0))[0];

  if (!surveyRel || !publishedVersion) {
    return (
      <UnavailableView
        title="แบบสอบถามยังไม่พร้อมเปิดรับคำตอบ"
        body="ไม่พบรุ่นแบบสอบถามที่เผยแพร่แล้ว กรุณากลับไปเลือกแบบสอบถามอื่น"
      />
    );
  }

  const [{ data: profile }, kycGate] = await Promise.all([
    adminClient
      .from('respondent_profiles')
      .select(
        'birth_year, age_confirmed_18_plus, pseudonym_id, display_alias, gender, region, province, education_level, occupations, income_range, interests',
      )
      .eq('user_id', ctx.userId)
      .maybeSingle(),
    evaluateSurveyKycGate({
      userId: ctx.userId,
      supabase: ctx.supabase,
      adminClient,
    }),
  ]);

  const profileComplete =
    calculateRespondentCompletion(profile ?? {}).percent === 100;

  const appMeta =
    ctx.user.app_metadata && typeof ctx.user.app_metadata === 'object'
      ? (ctx.user.app_metadata as Record<string, unknown>)
      : {};
  const userMeta =
    ctx.user.user_metadata && typeof ctx.user.user_metadata === 'object'
      ? (ctx.user.user_metadata as Record<string, unknown>)
      : {};
  const rawBirthDate =
    typeof appMeta.birth_date === 'string'
      ? appMeta.birth_date
      : typeof userMeta.birth_date === 'string'
        ? userMeta.birth_date
        : null;
  const ageRecord = evaluateAgeRecordStatus({
    birthDate: rawBirthDate,
    birthYear: profile?.birth_year,
    ageConfirmed18Plus: profile?.age_confirmed_18_plus,
  });

  let initialAttempt: Attempt = { state: 'blocked' };

  if (responseSandboxEnabled()) {
    const { data: rpcAttempt, error: rpcError } = await adminClient.rpc(
      'sandbox_response',
      {
        p_user: ctx.userId,
        p_survey: surveyRel.id,
        p_action: 'read',
        p_version: null,
        p_consent: null,
        p_revision: null,
        p_answers: {},
      },
    );

    if (!rpcError && rpcAttempt && typeof rpcAttempt === 'object') {
      const parsedAttempt = rpcAttempt as Attempt;
      if (parsedAttempt.state === 'ready' && !ageRecord.satisfied) {
        initialAttempt = { state: 'age' };
      } else if (parsedAttempt.state === 'ready' && !kycGate.allowed) {
        initialAttempt = { state: 'identity' };
      } else {
        initialAttempt = parsedAttempt;
      }
    } else {
      initialAttempt = { state: 'error' };
    }
  }

  return (
    <FullScreenSurveyClient
      meta={{
        projectId: String(project.id),
        surveyId: String(surveyRel.id),
        versionId: String(publishedVersion.id),
        title: String(project.title),
        description: project.description ? String(project.description) : null,
        categoryLabel: categoryLabel(String(project.category)),
        institutionName: project.institution_name
          ? String(project.institution_name)
          : null,
        estimatedMinutes:
          typeof publishedVersion.estimated_minutes === 'number'
            ? publishedVersion.estimated_minutes
            : null,
        rewardSatang:
          typeof publishedVersion.reward_satang_snapshot === 'number'
            ? publishedVersion.reward_satang_snapshot
            : null,
        consentVersion: String(publishedVersion.consent_version ?? '1.0'),
        consentContent: String(publishedVersion.consent_content_snapshot ?? ''),
        startsAt: surveyRel.start_at ? String(surveyRel.start_at) : null,
        endsAt: surveyRel.end_at ? String(surveyRel.end_at) : null,
        profileComplete,
        kycStatus: kycGate.kycStatus,
        kycGateEnforced: kycGate.enforced,
      }}
      initialAttempt={initialAttempt}
      initialNow={Date.now()}
    />
  );
}
