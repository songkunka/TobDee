import React from 'react';
import { SlowLoadNotice } from '@/components/ui/StateBlocks';
import '@/components/surveys/collector-pages.css';

export default function ProjectSettingsLoading() {
  return (
    <div
      className="cp-view"
      role="status"
      aria-busy="true"
      aria-label="กำลังโหลดหน้าตั้งค่าและงบประมาณโครงการ"
    >
      <span className="sr-only">กำลังโหลดหน้าตั้งค่าและงบประมาณโครงการ</span>

      {/* Matches ProjectSectionHeader */}
      <div className="cp-head cp-head-compact">
        <div className="cp-head-top">
          <div style={{ display: 'grid', gap: 10, flex: '1 1 200px', minWidth: 0 }}>
            <span className="td-shimmer td-skel-line" style={{ width: 140, height: 14 }} />
            <span className="td-shimmer td-skel-line" style={{ width: '52%', height: 26 }} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="td-shimmer td-skel-line" style={{ width: 96, height: 38, borderRadius: 12 }} />
          </div>
        </div>
      </div>

      {/* Matches 5-step stepper + active wizard panel */}
      <section className="cp-card cp-wiz-loading">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 8 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <span
              key={i}
              className="td-shimmer cp-skel-bar"
              style={{ height: 42 }}
            />
          ))}
        </div>
        <div className="td-shimmer cp-skel-bar" style={{ width: '38%', height: 22 }} />
        <div className="td-shimmer cp-skel-bar" style={{ width: '100%', height: 84 }} />
        <div className="td-shimmer cp-skel-bar" style={{ width: '100%', height: 112 }} />

        <SlowLoadNotice
          delayMs={5000}
          message="กำลังโหลดข้อมูลตั้งค่า โควตา และงบประมาณนานกว่าปกติ กรุณารอสักครู่หรือลองโหลดใหม่"
          retryLabel="ลองโหลดใหม่"
          useRouterRefresh
        />
      </section>
    </div>
  );
}
