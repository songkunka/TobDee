'use client';

import Link from 'next/link';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { formatBaht, projectStatusMeta } from './collector-meta';
import './collector-pages.css';

export interface ProjectBudgetRow {
  id: string;
  title: string;
  status: string;
  availableSatang: number;
  reservedSatang: number;
  rewardSatang: number;
  feeSatang?: number;
  feeBps?: number;
  totalPerResponseSatang: number;
  quotaTarget: number;
  requiredSatang: number;
}

export function CollectorBillingClient({
  projects,
}: {
  projects: ProjectBudgetRow[];
}) {
  const totalAvailable = projects.reduce((s, p) => s + p.availableSatang, 0);
  const totalReserved = projects.reduce((s, p) => s + p.reservedSatang, 0);
  const totalRequired = projects.reduce((s, p) => s + p.requiredSatang, 0);

  return (
    <div className="cp-view">
      {/* KPI Strip */}
      <div className="cp-kpis cp-kpis-3">
        <div className="cp-kpi cp-kpi-accent">
          <div>
            <small>ยอดงบประมาณพร้อมใช้รวม</small>
            <strong>{formatBaht(totalAvailable)}</strong>
            <span className="cp-kpi-sub">แยกกระเป๋าตามรายโครงการ</span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="wallet" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>งบประมาณที่กันไว้สำหรับผู้ตอบ</small>
            <strong>{formatBaht(totalReserved)}</strong>
            <span className="cp-kpi-sub">ล็อกไว้จ่ายเมื่อคำตอบผ่านเกณฑ์</span>
          </div>
          <span className="cp-kpi-icon cp-kpi-icon-mint" aria-hidden="true">
            <Icon name="privacy" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>งบประมาณตามโควตาที่ตั้งไว้</small>
            <strong>{formatBaht(totalRequired)}</strong>
            <span className="cp-kpi-sub">รวมค่าตอบแทนและค่าบริการแพลตฟอร์ม</span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="analytics" size={21} />
          </span>
        </div>
      </div>

      {/* How Project Budget Works */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>ระบบจัดการงบประมาณแยกตามแบบสอบถาม</h2>
            <p>ควบคุมต้นทุนการเก็บข้อมูลได้แม่นยำตามจำนวนผู้ตอบและรางวัลที่คุณกำหนด</p>
          </div>
          <Link href="/refund" className="cp-btn-ghost">
            นโยบายการคืนเงิน
          </Link>
        </div>
        <div className="cp-steps">
          <div className="cp-step">
            <span className="cp-step-num">1</span>
            <h3>แยกงบรางวัลและค่าบริการชัดเจน</h3>
            <p>งบรางวัลส่งต่อให้ผู้ตอบเต็มจำนวน ค่าบริการแพลตฟอร์มคำนวณแยกบรรทัดและแสดงยอดสุทธิก่อนยืนยันทุกครั้ง</p>
          </div>
          <div className="cp-step">
            <span className="cp-step-num">2</span>
            <h3>เติมงบเข้าโครงการ</h3>
            <p>งบประมาณถูกแยกบัญชีรายโครงการอย่างชัดเจน ไม่ปะปนกับโครงการอื่นหรือกระเป๋าผู้ตอบ</p>
          </div>
          <div className="cp-step">
            <span className="cp-step-num">3</span>
            <h3>กันงบและจ่ายเมื่อผ่านเกณฑ์</h3>
            <p>เมื่อเผยแพร่ ระบบจะกันงบตามโควตาและโอนรางวัลให้ผู้ตอบเฉพาะคำตอบที่ครบถ้วนผ่านเกณฑ์คุณภาพ</p>
          </div>
        </div>
      </section>

      {/* Per-Project Wallets */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>งบประมาณแยกตามแบบสอบถาม</h2>
            <p>เลือกแบบสอบถามเพื่อปรับโควตา ค่าตอบแทน หรือเติมงบประมาณก่อนเผยแพร่</p>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="cp-empty">
            <span className="cp-empty-icon" aria-hidden="true">
              <Icon name="wallet" size={26} />
            </span>
            <h3>ยังไม่มีโครงการในระบบ</h3>
            <p>สร้างแบบสอบถามแรกของคุณเพื่อตั้งค่างบประมาณและเริ่มเก็บข้อมูล</p>
            <Link href="/my-surveys/create" className="cp-btn-primary">
              + สร้างแบบสอบถามใหม่
            </Link>
          </div>
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>แบบสอบถาม</th>
                  <th>สถานะ</th>
                  <th>รางวัล / โควตา</th>
                  <th>งบที่ต้องใช้</th>
                  <th>พร้อมใช้ / กันไว้</th>
                  <th style={{ textAlign: 'right' }}>จัดการงบ</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const st = projectStatusMeta(p.status);
                  const shortfall = Math.max(
                    0,
                    p.requiredSatang - p.availableSatang - p.reservedSatang,
                  );
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/my-surveys/${p.id}`} className="cp-link-title">
                          {p.title}
                        </Link>
                      </td>
                      <td>
                        <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{formatBaht(p.rewardSatang)} / คน</div>
                        <div className="cp-hint">
                          {p.quotaTarget > 0
                            ? `โควตา ${p.quotaTarget.toLocaleString('th-TH')} คน`
                            : 'ยังไม่กำหนดโควตา'}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {p.requiredSatang > 0 ? formatBaht(p.requiredSatang) : '–'}
                        </div>
                        {p.quotaTarget > 0 && (
                          <div className="cp-hint">
                            รางวัล {formatBaht(p.rewardSatang * p.quotaTarget)} · ค่าบริการ{' '}
                            {formatBaht((p.feeSatang ?? 0) * p.quotaTarget)}
                          </div>
                        )}
                        {shortfall > 0 && p.status !== 'PUBLISHED' && (
                          <div className="cp-hint" style={{ color: 'var(--td-emerald)' }}>
                            ยังขาด {formatBaht(shortfall)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{formatBaht(p.availableSatang)}</div>
                        <div className="cp-hint">กันไว้ {formatBaht(p.reservedSatang)}</div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          href={`/my-surveys/${p.id}/settings#budget`}
                          className="cp-btn-ghost"
                        >
                          จัดการงบประมาณ <Icon name="arrow" size={14} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
