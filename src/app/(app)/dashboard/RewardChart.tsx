import Link from 'next/link';
import { Icon } from '@/components/profile-ui/WorkspaceUI';

type Entry = { direction: string; amount_satang: number; created_at: string };
const dayKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' });
const dayLabel = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'short',
});

export function RewardChart({ now, entries }: { now: Date; entries: Entry[] }) {
  const days = Array.from(
    { length: 7 },
    (_, i) => new Date(now.getTime() - (6 - i) * 86400000),
  );
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.direction !== 'CREDIT') continue;
    const key = dayKey.format(new Date(entry.created_at));
    totals.set(key, (totals.get(key) ?? 0) + Number(entry.amount_satang));
  }
  const amounts = days.map((day) => (totals.get(dayKey.format(day)) ?? 0) / 100);
  const weekTotal = amounts.reduce((sum, v) => sum + v, 0);
  const hasEarnings = weekTotal > 0;

  if (!hasEarnings) {
    return (
      <div className="db-chart-empty">
        <div className="db-chart-empty-head">
          <span>ยอดเข้า 7 วันล่าสุด</span>
          <strong>฿0.00</strong>
        </div>
        <p>ตอบแบบสอบถามเพื่อเริ่มสะสมยอดรางวัลเข้ากระเป๋าเงิน</p>
        <Link href="/surveys" className="db-chart-cta">
          <span>เลือกทำแบบสอบถาม</span>
          <Icon name="arrow" size={15} />
        </Link>
      </div>
    );
  }

  const max = Math.max(0.01, ...amounts);
  const latest = amounts.findLastIndex((n) => n > 0);

  return (
    <figure className="db-chart">
      <figcaption>
        <span>
          ยอดเข้า {dayLabel.format(days[0])} – {dayLabel.format(now)}
        </span>
        <strong>
          ฿
          {weekTotal.toLocaleString('th-TH', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </strong>
      </figcaption>
      <div className="db-chart-bars">
        {days.map((day, i) => {
          const amount = amounts[i];
          const heightPct = amount > 0 ? Math.max(10, Math.round((amount / max) * 100)) : 0;
          return (
            <div
              key={day.getTime()}
              className="db-chart-col"
              title={`${dayLabel.format(day)} · ฿${amount.toFixed(2)}`}
            >
              <span className="db-chart-val">
                {amount > 0
                  ? amount.toLocaleString('th-TH', { notation: 'compact' })
                  : ''}
              </span>
              <span className="db-chart-track" aria-hidden="true">
                {heightPct > 0 && (
                  <i
                    className={i === latest ? 'db-latest' : ''}
                    style={{ height: `${heightPct}%` }}
                  />
                )}
              </span>
              <span className="db-chart-day">
                {Number(dayKey.format(day).slice(-2))}
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
