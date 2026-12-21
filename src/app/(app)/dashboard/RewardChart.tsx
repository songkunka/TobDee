type Entry = { direction: string; amount_satang: number; created_at: string };
const dayKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' });
const dayLabel = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short' });

export function RewardChart({ now, entries }: { now: Date; entries: Entry[] }) {
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() - (6 - i) * 86400000));
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.direction !== 'CREDIT') continue;
    const key = dayKey.format(new Date(entry.created_at));
    totals.set(key, (totals.get(key) ?? 0) + Number(entry.amount_satang));
  }
  const amounts = days.map(day => (totals.get(dayKey.format(day)) ?? 0) / 100);
  const max = Math.max(0.01, ...amounts);
  const latest = amounts.findLastIndex(n => n > 0);
  return <figure className="db-chart">
    <figcaption>ยอดเข้า {dayLabel.format(days[0])} – {dayLabel.format(now)} (บาท)</figcaption>
    <div>{days.map((day, i) => (
      <div key={day.getTime()} title={dayLabel.format(day) + ' · ' + amounts[i] + ' บาท'}>
        <span>{amounts[i].toLocaleString('th-TH', { notation: 'compact' })}</span>
        <i className={i === latest ? 'db-latest' : ''} style={{ height: 70 * amounts[i] / max }} />
        <span>{Number(dayKey.format(day).slice(-2))}</span>
      </div>
    ))}</div>
  </figure>;
}
