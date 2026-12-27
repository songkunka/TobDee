import { SlowLoadNotice } from '@/components/ui/StateBlocks';
import './survey-list.css';

export default function SurveysLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="กำลังโหลดรายการแบบสอบถาม"
      className="survey-browser"
    >
      <span className="sr-only">กำลังโหลดรายการแบบสอบถาม...</span>

      {/* Matches .survey-filters (1fr 160px 168px, height 46px) */}
      <div className="survey-filters" aria-hidden="true">
        <div className="td-shimmer h-[46px] rounded-[12px] border border-[var(--td-line)] bg-[var(--td-surface)]" />
        <div className="td-shimmer h-[46px] rounded-[12px] border border-[var(--td-line)] bg-[var(--td-surface)]" />
        <div className="td-shimmer h-[46px] rounded-[12px] border border-[var(--td-line)] bg-[var(--td-surface)]" />
      </div>

      {/* Matches .survey-list + .survey-head (56px) + 4 .survey-line.survey-pick rows (min-height 99px) */}
      <div className="survey-list" aria-hidden="true">
        <div className="survey-line survey-head">
          <span className="td-shimmer td-skel-line h-3.5 w-28" />
          <span className="td-shimmer td-skel-line h-3.5 w-16" />
          <span className="td-shimmer td-skel-line h-3.5 w-24" />
        </div>
        {[0, 1, 2, 3].map((i) => (
          <article key={i}>
            <div className="survey-line survey-pick">
              <span className="survey-info">
                <span className="td-shimmer survey-icon" />
                <span className="grid flex-1 gap-2">
                  <span
                    className="td-shimmer td-skel-line h-4"
                    style={{ width: i % 2 === 0 ? '68%' : '56%' }}
                  />
                  <span
                    className="td-shimmer td-skel-line h-3"
                    style={{ width: i % 2 === 0 ? '34%' : '42%' }}
                  />
                </span>
              </span>
              <span className="td-shimmer td-skel-line h-3.5 w-20" />
              <span className="td-shimmer td-skel-line h-5 w-16" />
              <span className="td-shimmer td-skel-line h-11 w-full rounded-[10px]" />
            </div>
          </article>
        ))}
      </div>

      <div className="mt-4">
        <SlowLoadNotice
          useRouterRefresh
          message="กำลังโหลดรายการแบบสอบถามนานกว่าปกติ กรุณารอสักครู่หรือกดโหลดใหม่"
        />
      </div>
    </div>
  );
}
