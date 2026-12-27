import { SlowLoadNotice } from '@/components/ui/StateBlocks';
import '@/components/history/history.css';

export default function HistoryLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="กำลังโหลดประวัติการตอบ"
      className="history-view"
    >
      <span className="sr-only">กำลังโหลดประวัติการตอบ...</span>

      {/* Matches .history-tools (filter pills + search bar) */}
      <div className="history-tools" aria-hidden="true">
        <div className="flex flex-wrap gap-1.5">
          {[84, 78, 92, 86].map((w, i) => (
            <span
              key={i}
              className="td-shimmer td-skel-line h-[44px] rounded-[12px]"
              style={{ width: w }}
            />
          ))}
        </div>
        <div className="td-shimmer h-[45px] w-full max-w-[385px] flex-1 rounded-[12px] border border-[var(--td-line)] bg-[var(--td-surface)]" />
      </div>

      {/* Matches .history-day timeline + .history-list + .history-row (min-height 98px) */}
      {[0, 1].map((dayIdx) => (
        <section className="history-day" key={dayIdx} aria-hidden="true">
          <div className="mt-[22px] space-y-2">
            <span className="td-shimmer td-skel-line h-4 w-24" />
            <span className="td-shimmer td-skel-line h-3 w-20" />
          </div>
          <div className="history-list">
            {[0, 1].map((rowIdx) => (
              <div className="history-row" key={rowIdx}>
                <span className="td-shimmer td-skel-line h-3.5 w-12" />
                <span className="history-name">
                  <span className="td-shimmer h-12 w-12 shrink-0 rounded-[14px]" />
                  <span className="grid flex-1 gap-2">
                    <span
                      className="td-shimmer td-skel-line h-4"
                      style={{ width: rowIdx === 0 ? '64%' : '52%' }}
                    />
                    <span className="td-shimmer td-skel-line h-3 w-28" />
                  </span>
                </span>
                <span className="td-shimmer td-skel-line h-7 w-24 rounded-full" />
                <span className="td-shimmer td-skel-line h-5 w-16" />
                <span className="td-shimmer td-skel-line h-4 w-4 rounded-full" />
              </div>
            ))}
          </div>
        </section>
      ))}

      <div className="mt-4">
        <SlowLoadNotice
          useRouterRefresh
          message="กำลังโหลดประวัติการตอบนานกว่าปกติ กรุณารอสักครู่หรือกดโหลดใหม่"
        />
      </div>
    </div>
  );
}
