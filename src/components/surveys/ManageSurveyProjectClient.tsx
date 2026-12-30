'use client';

import { DeeDee } from '@/components/brand/DeeDee';
import Link from 'next/link';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { InfoTip } from '@/components/ui/InfoTip';
import { ProjectSectionHeader } from './ProjectSectionHeader';
import {
  criteriaSchema,
  summarizeTargetCriteriaGroups,
} from '@/modules/surveys/targeting';
import {
  categoryLabel,
  formatBaht,
  formatDurationThai,
  qualityFlagLabel,
  researcherTypeLabel,
  responseStatusMeta,
} from './collector-meta';
import './collector-pages.css';

export interface ProjectDetail {
  id: string;
  title: string;
  description: string | null;
  objective: string;
  category: string;
  researcher_type: string;
  institution_name: string | null;
  advisor_name: string | null;
  status: string;
  risk_level: string;
  requires_ethics_approval: boolean;
}

export interface AnalyticsData {
  totalResponses: number;
  averageDurationSeconds: number;
  statusCounts: Record<string, number>;
  qualityFlagCounts: Record<string, number>;
  questionCount?: number;
  quotaTarget?: number;
  quotaFilled?: number;
  availableSatang?: number;
  reservedSatang?: number;
  targetCriteria?: Record<string, unknown> | null;
}

interface ManageSurveyProjectClientProps {
  projectId: string;
  initialProject: ProjectDetail | null;
  initialAnalytics: AnalyticsData | null;
}

export function ManageSurveyProjectClient({
  projectId,
  initialProject,
  initialAnalytics,
}: ManageSurveyProjectClientProps) {
  const project = initialProject;
  const analytics = initialAnalytics;

  if (!project) {
    return (
      <div className="cp-card cp-empty">
        <span className="cp-empty-icon" aria-hidden="true">
          <Icon name="projects" size={26} />
        </span>
        <h3>ไม่พบโครงการหรือคุณไม่มีสิทธิ์เข้าถึง</h3>
        <p>กรุณาตรวจสอบบัญชีของคุณ หรือกลับไปเลือกโครงการจากรายการทั้งหมด</p>
        <Link href="/my-surveys" className="cp-btn-primary">
          กลับไปโครงการของฉัน
        </Link>
      </div>
    );
  }

  const totalResponses = analytics?.totalResponses ?? 0;
  const avgSeconds = analytics?.averageDurationSeconds ?? 0;
  const questionCount = analytics?.questionCount ?? 0;
  const quotaTarget = analytics?.quotaTarget ?? 0;
  const quotaFilled = analytics?.quotaFilled ?? 0;
  const quotaPct =
    quotaTarget > 0
      ? Math.min(100, Math.round((quotaFilled / quotaTarget) * 100))
      : 0;
  const availableSatang = analytics?.availableSatang ?? 0;
  const reservedSatang = analytics?.reservedSatang ?? 0;
  const isPublished =
    project.status === 'PUBLISHED' ||
    project.status === 'PAUSED' ||
    project.status === 'CLOSED' ||
    project.status === 'COMPLETED';
  const parsedCriteria = criteriaSchema.safeParse(analytics?.targetCriteria ?? {});
  const targetGroups = parsedCriteria.success
    ? summarizeTargetCriteriaGroups(parsedCriteria.data)
    : [];

  const trimmedObjective = project.objective?.trim() ?? '';
  const trimmedDescription = project.description?.trim() ?? '';
  const showDistinctDescription =
    Boolean(trimmedDescription) && trimmedDescription !== trimmedObjective;

  return (
    <div className="cp-view">
      <ProjectSectionHeader
        project={project}
        active="overview"
        responseCount={totalResponses}
      />

      {project.status === 'PAUSED' && (
        <div className="cp-notice" role="status">
          <strong>พักรับคำตอบชั่วคราว</strong> — กดปุ่ม &ldquo;เปิดรับคำตอบต่อ&rdquo; ด้านบนเมื่อพร้อมรับคำตอบอีกครั้ง
        </div>
      )}

      {project.status === 'CLOSED' && (
        <div className="cp-notice" role="status">
          <strong>ปิดรับคำตอบแล้ว</strong> — สามารถตรวจสอบคำตอบและส่งออก CSV/Excel ได้ตลอดเวลา
        </div>
      )}

      {/* Pre-Publish Mode vs Live Analytics KPI Strip */}
      {isPublished ? (
        <div className="cp-kpis">
          <div className="cp-kpi cp-kpi-accent">
            <div>
              <small>คำตอบที่ได้รับ</small>
              <strong>{totalResponses.toLocaleString('th-TH')}</strong>
              <span className="cp-kpi-sub">
                {quotaTarget > 0
                  ? `จากโควตา ${quotaTarget.toLocaleString('th-TH')} คน`
                  : 'ยังไม่ได้กำหนดโควตา'}
              </span>
            </div>
            <span className="cp-kpi-icon" aria-hidden="true">
              <Icon name="responses" size={21} />
            </span>
          </div>

          <div className="cp-kpi">
            <div>
              <small>ความคืบหน้าโควตา</small>
              <strong>{quotaPct}%</strong>
              <span className="cp-kpi-sub">
                ตอบครบ {quotaFilled.toLocaleString('th-TH')} คน
              </span>
            </div>
            <span className="cp-kpi-icon cp-kpi-icon-mint" aria-hidden="true">
              <Icon name="analytics" size={21} />
            </span>
          </div>

          <div className="cp-kpi">
            <div>
              <small>เวลาตอบเฉลี่ย</small>
              <strong>{formatDurationThai(avgSeconds)}</strong>
              <span className="cp-kpi-sub">{questionCount} ข้อ</span>
            </div>
            <span className="cp-kpi-icon" aria-hidden="true">
              <Icon name="clock" size={21} />
            </span>
          </div>

          <div className="cp-kpi">
            <div>
              <small>งบประมาณโครงการ</small>
              <strong>{formatBaht(availableSatang + reservedSatang)}</strong>
              <span className="cp-kpi-sub">
                พร้อมใช้ {formatBaht(availableSatang)} · กันไว้{' '}
                {formatBaht(reservedSatang)}
              </span>
            </div>
            <span className="cp-kpi-icon" aria-hidden="true">
              <Icon name="wallet" size={21} />
            </span>
          </div>
        </div>
      ) : (
        <div className="cp-kpis cp-kpis-3">
          <div className="cp-kpi">
            <div>
              <small>คำถามในแบบสอบถาม</small>
              <strong>{questionCount.toLocaleString('th-TH')} ข้อ</strong>
              <span className="cp-kpi-sub">
                {questionCount > 0 ? 'พร้อมแก้ไขหรือพรีวิว' : 'ยังไม่ได้เพิ่มคำถาม'}
              </span>
            </div>
            <span className="cp-kpi-icon" aria-hidden="true">
              <Icon name="create" size={20} />
            </span>
          </div>

          <div className="cp-kpi">
            <div>
              <small>โควตาเป้าหมาย</small>
              <strong>
                {quotaTarget > 0
                  ? `${quotaTarget.toLocaleString('th-TH')} คน`
                  : 'ยังไม่กำหนด'}
              </strong>
              <span className="cp-kpi-sub">
                {targetGroups.length > 0
                  ? `กำหนดคุณสมบัติ ${targetGroups.length} หมวด`
                  : 'เปิดรับทุกกลุ่ม (อายุ 20 ปีขึ้นไป)'}
              </span>
            </div>
            <span className="cp-kpi-icon cp-kpi-icon-mint" aria-hidden="true">
              <Icon name="analytics" size={20} />
            </span>
          </div>

          <div className="cp-kpi">
            <div>
              <small>งบพร้อมใช้ในโครงการ</small>
              <strong>{formatBaht(availableSatang)}</strong>
              <span className="cp-kpi-sub">
                {reservedSatang > 0
                  ? `กันไว้แล้ว ${formatBaht(reservedSatang)}`
                  : 'กันงบเมื่อกดเผยแพร่'}
              </span>
            </div>
            <span className="cp-kpi-icon" aria-hidden="true">
              <Icon name="wallet" size={20} />
            </span>
          </div>
        </div>
      )}

      {/* Launch Workflow Stepper (compact, shown before launch) */}
      {!isPublished && (
        <section className="cp-card">
          <div className="cp-card-head">
            <div className="cp-wiz-title-group">
              <h2>ขั้นตอนก่อนเปิดรับคำตอบ</h2>
              <InfoTip
                label="ขั้นตอนเปิดรับคำตอบ"
                title="ลำดับการเตรียมโครงการ"
                text="เตรียมคำถามให้เรียบร้อย จากนั้นตั้งค่ากลุ่มเป้าหมาย โควตา งบประมาณ และยืนยันเผยแพร่ในหน้าตั้งค่าและเผยแพร่"
                align="start"
              />
            </div>
          </div>

          <div className="cp-steps">
            <div className={`cp-step ${questionCount > 0 ? 'cp-step-done' : ''}`}>
              <span className="cp-step-num">{questionCount > 0 ? '✓' : '1'}</span>
              <h3>ออกแบบคำถาม</h3>
              <p>
                {questionCount > 0
                  ? `มีคำถามแล้ว ${questionCount} ข้อ`
                  : 'เพิ่มคำถามและตั้งค่าความยินยอม'}
              </p>
              <Link href={`/my-surveys/${projectId}/edit`} className="cp-step-link">
                {questionCount > 0 ? 'แก้ไขคำถาม' : 'เริ่มออกแบบคำถาม'}{' '}
                <Icon name="arrow" size={14} />
              </Link>
            </div>

            <div className={`cp-step ${quotaTarget > 0 ? 'cp-step-done' : ''}`}>
              <span className="cp-step-num">{quotaTarget > 0 ? '✓' : '2'}</span>
              <h3>กลุ่มเป้าหมายและงบประมาณ</h3>
              <p>
                {quotaTarget > 0
                  ? `โควตา ${quotaTarget.toLocaleString('th-TH')} คน`
                  : 'กำหนดคุณสมบัติผู้ตอบและโควตา'}
              </p>
              <Link
                href={`/my-surveys/${projectId}/settings#target`}
                className="cp-step-link"
              >
                ตั้งค่าเป้าหมายและงบ <Icon name="arrow" size={14} />
              </Link>
            </div>

            <div className="cp-step">
              <span className="cp-step-num">3</span>
              <h3>ตรวจความพร้อมและเผยแพร่</h3>
              <p>ตรวจจริยธรรม เติมงบ และยืนยันเปิดรับคำตอบ</p>
              <Link
                href={`/my-surveys/${projectId}/settings#summary`}
                className="cp-step-link"
              >
                ไปหน้าสรุปและเผยแพร่ <Icon name="arrow" size={14} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Clean Project Summary Card */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div className="cp-wiz-title-group">
            <h2>รายละเอียดโครงการ</h2>
            <InfoTip
              label="รายละเอียดโครงการ"
              title="ข้อมูลที่แสดงต่อผู้ตอบและผู้ตรวจ"
              text="หมวดหมู่ บทบาท วัตถุประสงค์ และกลุ่มเป้าหมายที่บันทึกไว้ สามารถแก้ไขได้ก่อนเผยแพร่"
              align="start"
            />
          </div>
          {!isPublished && (
            <Link
              href={`/my-surveys/${projectId}/settings#metadata`}
              className="cp-btn-ghost"
            >
              แก้ไขข้อมูล
            </Link>
          )}
        </div>

        <dl className="cp-dl">
          <div>
            <dt>หมวดหมู่โครงการ</dt>
            <dd>{categoryLabel(project.category)}</dd>
          </div>
          <div>
            <dt>บทบาทผู้เก็บข้อมูล</dt>
            <dd>{researcherTypeLabel(project.researcher_type)}</dd>
          </div>
          {project.institution_name?.trim() && (
            <div>
              <dt>หน่วยงาน / สถาบัน</dt>
              <dd>{project.institution_name}</dd>
            </div>
          )}
          {project.advisor_name?.trim() && (
            <div>
              <dt>อาจารย์ที่ปรึกษา / ผู้รับผิดชอบ</dt>
              <dd>{project.advisor_name}</dd>
            </div>
          )}

          <div className="cp-field-full">
            <div className="cp-overview-subhead">
              <dt>กลุ่มเป้าหมายที่กำหนด</dt>
              {!isPublished && (
                <Link
                  href={`/my-surveys/${projectId}/settings#target`}
                  className="cp-summary-edit-link"
                >
                  แก้ไขกลุ่มเป้าหมาย
                </Link>
              )}
            </div>
            <dd>
              {targetGroups.length === 0 ? (
                <div className="cp-target-summary-empty">
                  เปิดรับผู้ตอบทุกกลุ่มที่มีอายุ 20 ปีขึ้นไป
                </div>
              ) : (
                <div className="cp-overview-target-box">
                  <dl className="cp-target-summary-list">
                    {targetGroups.map((group) => (
                      <div className="cp-target-summary-row" key={group.key}>
                        <dt>{group.label}</dt>
                        <dd>
                          {group.values.map((val) => (
                            <span className="cp-target-summary-chip" key={val}>
                              {val}
                            </span>
                          ))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </dd>
          </div>

          <div className="cp-field-full">
            <dt>วัตถุประสงค์การเก็บข้อมูล</dt>
            <dd>{trimmedObjective || '–'}</dd>
          </div>

          {showDistinctDescription && (
            <div className="cp-field-full">
              <dt>คำอธิบายสำหรับผู้ตอบ</dt>
              <dd>{trimmedDescription}</dd>
            </div>
          )}
        </dl>
      </section>

      {/* Status & Quality Breakdown — shown once published or responses exist */}
      {analytics && (isPublished || totalResponses > 0) && (
        <div className="cp-grid-2">
          <section className="cp-card">
            <div className="cp-card-head">
              <div className="cp-wiz-title-group">
                <h2>สรุปสถานะคำตอบ</h2>
                <InfoTip
                  label="สถานะคำตอบ"
                  title="จำนวนคำตอบแยกตามสถานะ"
                  text="แสดงจำนวนคำตอบทั้งหมดแยกตามสถานะการตรวจสอบและอนุมัติรางวัล"
                  align="start"
                />
              </div>
              <Link
                href={`/my-surveys/${projectId}/responses`}
                className="cp-btn-ghost"
              >
                ดูทั้งหมด
              </Link>
            </div>
            {Object.keys(analytics.statusCounts).length === 0 ? (
              <p className="cp-hint">ยังไม่มีคำตอบในโครงการนี้</p>
            ) : (
              <div className="space-y-3">
                {Object.entries(analytics.statusCounts).map(([status, count]) => {
                  const st = responseStatusMeta(status);
                  return (
                    <div
                      key={status}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span className={`cp-pill cp-pill-${st.tone}`}>
                        {st.label}
                      </span>
                      <strong>{count.toLocaleString('th-TH')} รายการ</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="cp-card">
            <div className="cp-card-head">
              <div className="cp-wiz-title-group">
                <h2>การคัดกรองคุณภาพคำตอบ</h2>
                <InfoTip
                  label="การคัดกรองคุณภาพคำตอบ"
                  title="ระบบตรวจจับความผิดปกติอัตโนมัติ"
                  text="ระบบช่วยแจ้งเตือนพฤติกรรมการตอบที่เร็วผิดปกติหรือมีรูปแบบซ้ำ เพื่อให้คุณตรวจสอบก่อนอนุมัติ"
                  align="start"
                />
              </div>
            </div>
            {Object.keys(analytics.qualityFlagCounts).length === 0 ? (
              <p className="cp-hint">
                ไม่พบรายการแจ้งเตือนคุณภาพข้อมูล
                <DeeDee pose="sleep" placement="inline" />
              </p>
            ) : (
              <div className="space-y-3">
                {Object.entries(analytics.qualityFlagCounts).map(
                  ([code, count]) => (
                    <div
                      key={code}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 14,
                      }}
                    >
                      <span>{qualityFlagLabel(code)}</span>
                      <strong>{count.toLocaleString('th-TH')} รายการ</strong>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
