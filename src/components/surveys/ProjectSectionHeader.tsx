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

const LIVE_OR_ENDED_STATUSES = new Set([
  'PUBLISHED',
  'PAUSED',
  'CLOSED',
  'COMPLETED',
]);

export function ProjectSectionHeader({
  project,
  active,
  responseCount = 0,
}: {
  project: ProjectHeaderSummary;
  active: 'overview' | 'responses' | 'analytics' | 'settings';
  responseCount?: number;
}) {
  const st = projectStatusMeta(project.status);
  const base = `/my-surveys/${encodeURIComponent(project.id)}`;
  const isLiveOrEnded = LIVE_OR_ENDED_STATUSES.has(project.status);
  const canExport = isLiveOrEnded || responseCount > 0;

  return (
    <header className="cp-head cp-head-compact">
      <div className="cp-head-top">
        <div className="min-w-0">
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
          {!isLiveOrEnded && active === 'overview' && (
            <Link href={`${base}/edit`} className="cp-btn-primary">
              <Icon name="create" size={16} />
              <span>ออกแบบคำถาม</span>
            </Link>
          )}
          {!isLiveOrEnded && active === 'settings' && (
            <Link href={`${base}/edit`} className="cp-btn-secondary">
              <Icon name="create" size={15} />
              <span>ออกแบบคำถาม</span>
            </Link>
          )}
          {canExport && (
            <>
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
            </>
          )}
        </div>
      </div>
    </header>
  );
}
