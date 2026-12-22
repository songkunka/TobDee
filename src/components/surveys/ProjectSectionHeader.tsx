'use client';

import Link from 'next/link';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { categoryLabel, projectStatusMeta } from './collector-meta';
import { ProjectLifecycleActions } from './ProjectLifecycleActions';
import './collector-pages.css';

export interface ProjectHeaderSummary {
  id: string;
  title: string;
  category: string;
  institution_name: string | null;
  status: string;
}

export function ProjectSectionHeader({
  project,
  active,
}: {
  project: ProjectHeaderSummary;
  active: 'overview' | 'responses' | 'analytics' | 'settings';
}) {
  const st = projectStatusMeta(project.status);
  const base = `/my-surveys/${encodeURIComponent(project.id)}`;

  return (
    <header className="cp-head">
      <div className="cp-head-top">
        <div>
          <Link href="/my-surveys" className="cp-breadcrumb">
            ← แบบสอบถามของฉัน
          </Link>
          <div className="cp-title-row">
            <h1>{project.title}</h1>
            <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
          </div>
          <p className="cp-subtitle">
            {categoryLabel(project.category)}
            {project.institution_name ? ` · ${project.institution_name}` : ''}
          </p>
        </div>

        <div className="cp-head-actions">
          <ProjectLifecycleActions projectId={project.id} status={project.status} />
          {!['PUBLISHED', 'PAUSED', 'CLOSED'].includes(project.status) && (
            <Link href={`${base}/edit`} className="cp-btn-primary">
              <Icon name="create" size={16} />
              <span>ออกแบบคำถาม</span>
            </Link>
          )}
          <a
            href={`/api/v1/my-surveys/${project.id}/export?format=csv`}
            className="cp-btn-secondary"
          >
            <Icon name="download" size={15} />
            <span>CSV</span>
          </a>
          <a
            href={`/api/v1/my-surveys/${project.id}/export?format=xlsx`}
            className="cp-btn-secondary"
          >
            <Icon name="download" size={15} />
            <span>Excel</span>
          </a>
        </div>
      </div>

      <nav className="cp-head-tabs" aria-label="ส่วนจัดการแบบสอบถาม">
        <Link
          href={base}
          className="cp-head-tab"
          aria-current={active === 'overview' ? 'page' : undefined}
        >
          <Icon name="overview" size={16} />
          <span>ภาพรวม</span>
        </Link>
        <Link href={`${base}/edit`} className="cp-head-tab">
          <Icon name="create" size={16} />
          <span>ออกแบบคำถาม</span>
        </Link>
        <Link
          href={`${base}/responses`}
          className="cp-head-tab"
          aria-current={active === 'responses' ? 'page' : undefined}
        >
          <Icon name="responses" size={16} />
          <span>คำตอบที่ได้รับ</span>
        </Link>
        <Link
          href={`${base}/analytics`}
          className="cp-head-tab"
          aria-current={active === 'analytics' ? 'page' : undefined}
        >
          <Icon name="analytics" size={16} />
          <span>วิเคราะห์รายข้อ</span>
        </Link>
        <Link
          href={`${base}/settings`}
          className="cp-head-tab"
          aria-current={active === 'settings' ? 'page' : undefined}
        >
          <Icon name="settings" size={16} />
          <span>ตั้งค่าและเผยแพร่</span>
        </Link>
      </nav>
    </header>
  );
}
