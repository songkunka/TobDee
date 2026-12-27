import { useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { getWithdrawalStatusMeta } from '@/modules/wallet/withdrawals';

export type Entry = { id: string; created_at: string; amount_satang: number };
export type Withdrawal = Entry & {
  status: string;
  fee_satang: number;
  failure_reason?: string | null;
  destination?: string;
};

export const money = (satang: number) =>
  '฿' +
  (satang / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function WalletHistory({
  credits,
  withdrawals,
}: {
  credits: Entry[];
  withdrawals: Withdrawal[];
}) {
  const [tab, setTab] = useState(0);
  const rows = [
    ...(tab === 2 ? [] : credits),
    ...(tab === 1 ? [] : withdrawals),
  ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  return (
    <section className="wallet-panel wallet-history">
      <div className="wallet-between">
        <h2>ประวัติรายการ</h2>
        <div role="group" aria-label="ประเภทรายการ">
          {['ทั้งหมด', 'เงินเข้า', 'ถอนเงิน'].map((label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={tab === index}
              onClick={() => setTab(index)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="wallet-row wallet-head" aria-hidden="true">
        <span>รายการ</span>
        <span>วันที่และเวลา</span>
        <span>สถานะ</span>
        <span>จำนวนเงิน</span>
      </div>

      {!rows.length && (
        <p className="wallet-empty">
          ยังไม่มีรายการ{['ในกระเป๋าเงิน', 'เงินเข้า', 'ถอนเงิน'][tab]}
        </p>
      )}

      {rows.map((row) => {
        const out = 'status' in row ? (row as Withdrawal) : null;
        const meta = out ? getWithdrawalStatusMeta(out.status) : null;
        const tagClass =
          !meta || meta.tone === 'success'
            ? 'wallet-tag'
            : meta.tone === 'danger'
              ? 'wallet-tag wallet-tag-danger'
              : meta.tone === 'muted'
                ? 'wallet-tag wallet-tag-muted'
                : 'wallet-tag wallet-tag-pending';
        const isCompletedOut = out?.status === 'COMPLETED';
        const isPendingOut =
          out?.status === 'REQUESTED' ||
          out?.status === 'RISK_CHECK' ||
          out?.status === 'PROCESSING';

        return (
          <div key={row.id} className="wallet-row" data-out={!!out}>
            <div className="wallet-line">
              <span className="wallet-symbol">
                <Icon name="arrow" size={19} />
              </span>
              <span>
                <b>
                  {out
                    ? 'ถอนเงิน' + (out.destination ? ' · ' + out.destination : '')
                    : 'เงินเข้ากระเป๋าเงิน'}
                </b>
                {out && <small>ค่าธรรมเนียม {money(out.fee_satang)}</small>}
                {out?.status === 'FAILED' && out.failure_reason && (
                  <small className="wallet-fail-reason">
                    เหตุผล: {out.failure_reason}
                  </small>
                )}
              </span>
            </div>

            <time dateTime={row.created_at}>
              {new Date(row.created_at).toLocaleString('th-TH', {
                timeZone: 'Asia/Bangkok',
                day: 'numeric',
                month: 'short',
                year: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </time>

            <span className={tagClass}>{meta ? meta.label : 'รับแล้ว'}</span>

            <strong>
              {out ? (isCompletedOut || isPendingOut ? '−' : '') : '+'}
              {money(row.amount_satang)}
            </strong>
          </div>
        );
      })}
    </section>
  );
}
