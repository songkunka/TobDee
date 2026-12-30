import React from 'react';
import { SlowLoadNotice } from '@/components/ui/StateBlocks';
import '@/components/surveys/collector-pages.css';

export default function ProjectResponsesLoading() {
  return (
    <div
      className="cp-view"
      role="status"
      aria-busy="true"
      aria-label="กำลังโหลดคำตอบที่ได้รับ"
    >
      <span className="sr-only">กำลังโหลดคำตอบที่ได้รับ</span>

      {/* Matches ProjectSectionHeader */}
      <div className="cp-head cp-head-compact">
        <div className="cp-head-top">
          <div style={{ display: 'grid', gap: 10, flex: '1 1 200px', minWidth: 0 }}>
            <span className="td-shimmer td-skel-line" style={{ width: 132, height: 14 }} />
            <span className="td-shimmer td-skel-line" style={{ width: '56%', height: 26 }} />
            <span className="td-shimmer td-skel-line" style={{ width: '34%', height: 14 }} />
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="td-shimmer td-skel-line" style={{ width: 92, height: 40, borderRadius: 12 }} />
            <span className="td-shimmer td-skel-line" style={{ width: 84, height: 40, borderRadius: 12 }} />
          </div>
        </div>
      </div>

      {/* Matches Responses Card + Toolbar + Rows */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div style={{ display: 'grid', gap: 8, flex: '1 1 200px', minWidth: 0 }}>
            <span className="td-shimmer td-skel-line" style={{ width: 'min(220px, 100%)', height: 20 }} />
            <span className="td-shimmer td-skel-line" style={{ width: '68%', height: 14 }} />
          </div>
          <span className="td-shimmer td-skel-line" style={{ width: 98, height: 40, borderRadius: 12 }} />
        </div>

        <div className="cp-toolbar" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <span
                key={i}
                className="td-shimmer td-skel-line"
                style={{ width: 104, height: 36, borderRadius: 999 }}
              />
            ))}
          </div>
          <span className="td-shimmer td-skel-line" style={{ width: 'min(220px, 100%)', height: 40, borderRadius: 12 }} />
        </div>

        <div className="td-skel-list">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="td-skel-row">
              <div className="td-skel-row-main">
                <span
                  className="td-shimmer td-skel-line"
                  style={{ width: i % 2 === 0 ? '32%' : '28%', height: 15 }}
                />
                <span
                  className="td-shimmer td-skel-line"
                  style={{ width: i % 2 === 0 ? '48%' : '42%', height: 12 }}
                />
              </div>
              <span
                className="td-shimmer td-skel-line"
                style={{ width: 88, height: 34, borderRadius: 10, flexShrink: 0 }}
              />
            </div>
          ))}
        </div>

        <div style={{ marginTop: 14 }}>
          <SlowLoadNotice
            delayMs={5000}
            message="กำลังโหลดรายการคำตอบนานกว่าปกติ กรุณารอสักครู่หรือลองโหลดใหม่"
            retryLabel="โหลดใหม่"
            useRouterRefresh
          />
        </div>
      </section>
    </div>
  );
}
