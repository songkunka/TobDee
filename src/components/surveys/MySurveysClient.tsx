'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { illustration } from '@/components/surveys/illustration';
import './my-surveys.css';

export interface MySurveyProjectItem {
  id: string;
  title: string;
  description: string | null;
  category: string;
  categoryLabel: string;
  institutionName: string | null;
  status: string;
  createdAt: string;
  rewardSatang: number | null;
  estimatedMinutes: number | null;
}

type FilterKey = 'all' | 'draft' | 'review' | 'published' | 'closed';

const STATUS_META: Record<
  string,
  { label: string; group: FilterKey; tone: 'success' | 'warning' | 'info' | 'danger' | 'neutral' }
> = {
  DRAFT: { label: 'ฉบับร่าง', group: 'draft', tone: 'warning' },
  NEEDS_REVISION: { label: 'ต้องแก้ไข', group: 'draft', tone: 'warning' },
  FUNDING_REQUIRED: { label: 'รอตั้งค่างบประมาณ', group: 'review', tone: 'warning' },
  DOCUMENT_REVIEW: { label: 'รอตรวจเอกสาร', group: 'review', tone: 'info' },
  ADMIN_REVIEW: { label: 'รอตรวจสอบ', group: 'review', tone: 'info' },
  PUBLISHED: { label: 'กำลังเปิดรับคำตอบ', group: 'published', tone: 'success' },
  PAUSED: { label: 'พักชั่วคราว', group: 'closed', tone: 'neutral' },
  CLOSED: { label: 'ปิดรับแล้ว', group: 'closed', tone: 'neutral' },
  COMPLETED: { label: 'เก็บข้อมูลครบแล้ว', group: 'closed', tone: 'success' },
  REJECTED: { label: 'ไม่ผ่านการอนุมัติ', group: 'draft', tone: 'danger' },
};

function statusOf(status: string) {
  return STATUS_META[status] ?? { label: status, group: 'draft' as FilterKey, tone: 'neutral' as const };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
    timeZone: 'Asia/Bangkok',
  });
}

export function MySurveysClient({ projects }: { projects: MySurveyProjectItem[] }) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState('');

  const counts = useMemo(() => {
    const map: Record<FilterKey, number> = { all: projects.length, draft: 0, review: 0, published: 0, closed: 0 };
    for (const p of projects) {
      map[statusOf(p.status).group] += 1;
    }
    return map;
  }, [projects]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter !== 'all' && statusOf(p.status).group !== filter) return false;
      if (!term) return true;
      return [p.title, p.categoryLabel, p.institutionName ?? '', p.description ?? '']
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [projects, filter, query]);

  const tabs: Array<{ key: FilterKey; label: string }> = [
    { key: 'all', label: 'ทั้งหมด' },
    { key: 'published', label: 'เปิดรับอยู่' },
    { key: 'draft', label: 'ฉบับร่าง' },
    { key: 'review', label: 'รอตรวจสอบ' },
    { key: 'closed', label: 'ปิดรับแล้ว' },
  ];

  return (
    <div className="ms-view">
      {/* KPI Summary Strip */}
      <div className="ms-kpis">
        <div className="ms-kpi ms-kpi-accent">
          <div>
            <small>แบบสอบถามทั้งหมด</small>
            <strong>{counts.all}</strong>
          </div>
          <span className="ms-kpi-icon" aria-hidden="true">
            <Icon name="projects" size={21} />
          </span>
        </div>

        <div className="ms-kpi">
          <div>
            <small>กำลังเปิดรับคำตอบ</small>
            <strong>{counts.published}</strong>
          </div>
          <span className="ms-kpi-icon ms-kpi-icon-mint" aria-hidden="true">
            <Icon name="surveys" size={21} />
          </span>
        </div>

        <div className="ms-kpi">
          <div>
            <small>ฉบับร่างและรอตรวจสอบ</small>
            <strong>{counts.draft + counts.review}</strong>
          </div>
          <span className="ms-kpi-icon" aria-hidden="true">
            <Icon name="create" size={21} />
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="ms-toolbar">
        <div className="ms-tabs" role="group" aria-label="กรองตามสถานะแบบสอบถาม">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className="ms-tab"
              aria-pressed={filter === tab.key}
              onClick={() => setFilter(tab.key)}
            >
              {tab.label}
              <span>{counts[tab.key]}</span>
            </button>
          ))}
        </div>

        <div className="ms-controls">
          <label className="ms-search">
            <Icon name="search" size={18} />
            <input
              type="search"
              aria-label="ค้นหาแบบสอบถาม"
              placeholder="ค้นหาชื่อแบบสอบถามหรือหมวดหมู่"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Link href="/my-surveys/create" className="ms-create-btn">
            <span>+ สร้างแบบสอบถามใหม่</span>
          </Link>
        </div>
      </div>

      {/* Project List or Empty State */}
      {projects.length === 0 ? (
        <div className="ms-empty">
          <span className="ms-empty-icon" aria-hidden="true">
            <Icon name="projects" size={28} />
          </span>
          <h2>เริ่มสร้างแบบสอบถามแรกของคุณ</h2>
          <p>
            สร้างคำถาม กำหนดกลุ่มเป้าหมายและค่าตอบแทน เพื่อเริ่มเก็บข้อมูลคุณภาพได้ทันที
          </p>
          <Link href="/my-surveys/create" className="ms-create-btn">
            + สร้างแบบสอบถามแรกของคุณ
          </Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="ms-empty">
          <span className="ms-empty-icon" aria-hidden="true">
            <Icon name="search" size={26} />
          </span>
          <h2>ไม่พบแบบสอบถามที่ตรงกับเงื่อนไข</h2>
          <p>ลองเปลี่ยนตัวกรองสถานะหรือคำค้นหาใหม่อีกครั้ง</p>
          <button
            type="button"
            className="ms-act-manage"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
          >
            แสดงแบบสอบถามทั้งหมด
          </button>
        </div>
      ) : (
        <div className="ms-list">
          <div className="ms-list-head" aria-hidden="true">
            <span>ชื่อแบบสอบถามและหมวดหมู่</span>
            <span>สถานะ</span>
            <span>รางวัล / เวลา</span>
            <span style={{ textAlign: 'right' }}>การจัดการ</span>
          </div>

          {filtered.map((p) => {
            const st = statusOf(p.status);
            const art = illustration(p.title, p.category);
            return (
              <article key={p.id} className="ms-row">
                <div className="ms-info">
                  <span
                    className="ms-art"
                    aria-hidden="true"
                    style={art ? { backgroundImage: `url(/dashboard/${art}.svg)` } : undefined}
                  >
                    {!art && <Icon name="projects" size={20} />}
                  </span>
                  <div className="ms-title-wrap">
                    <Link href={`/my-surveys/${p.id}`} className="ms-title-link">
                      {p.title}
                    </Link>
                    <span className="ms-meta">
                      {p.categoryLabel}
                      {p.institutionName ? ` · ${p.institutionName}` : ''}
                      {` · สร้างเมื่อ ${formatDate(p.createdAt)}`}
                    </span>
                  </div>
                </div>

                <div>
                  <span className={`ms-status ms-status-${st.tone}`}>{st.label}</span>
                </div>

                <div className="ms-metric">
                  <strong>
                    {p.rewardSatang != null ? `฿${(p.rewardSatang / 100).toFixed(2)}` : 'ยังไม่ระบุ'}
                  </strong>
                  <span>{p.estimatedMinutes != null ? `~${p.estimatedMinutes} นาที` : 'รอกำหนดเวลา'}</span>
                </div>

                <div className="ms-actions">
                  <Link href={`/my-surveys/${p.id}/edit`} className="ms-act-edit">
                    แก้ไขคำถาม
                  </Link>
                  <Link href={`/my-surveys/${p.id}`} className="ms-act-manage">
                    จัดการ <Icon name="arrow" size={15} />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
