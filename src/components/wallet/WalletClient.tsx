'use client';

import { useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { apiRequest } from '@/lib/api/client';
import {
  ACTIVE_WITHDRAWAL_STATUSES,
  type WithdrawalPolicySummary,
} from '@/modules/wallet/withdrawals';
import { NameWarning, ProviderLogo, banks, providers, type Provider } from './Accounts';
import { WalletHistory, money, type Entry, type Withdrawal } from './WalletHistory';
import './wallet.css';

const headings = {
  channel: 'เลือกช่องทางการรับเงิน',
  details: 'ระบุรายละเอียดการถอนเงิน',
  review: 'ตรวจสอบรายการก่อนยืนยัน',
  submitted: 'ส่งคำขอถอนเงินแล้ว',
};
type Step = keyof typeof headings;

const DEFAULT_DISABLED_POLICY: WithdrawalPolicySummary = {
  enabled: false,
  mode: 'disabled',
  minWithdrawalSatang: 0,
  withdrawalFeeSatang: 0,
  reasonCode: 'withdrawals_disabled',
  missingRequirements: [],
};

type Props = {
  userId: string;
  availableSatang: number;
  pendingWithdrawalSatang?: number;
  heldSatang?: number;
  withdrawalFeeSatang?: number;
  withdrawalPolicy?: WithdrawalPolicySummary;
  credits: Entry[];
  withdrawals: Withdrawal[];
};

function mapWithdrawalError(code?: string, reason?: string, minWithdrawal?: number): string {
  if (reason === 'active_withdrawal_in_progress' || reason === 'withdrawal_already_in_progress') {
    return 'คุณมีคำขอถอนเงินที่อยู่ระหว่างดำเนินการอยู่แล้ว กรุณารอให้รายการเดิมเสร็จสิ้นก่อนส่งคำขอใหม่';
  }
  if (reason === 'insufficient_respondent_balance') {
    return 'ยอดเงินพร้อมถอนไม่เพียงพอสำหรับจำนวนเงินและค่าธรรมเนียมนี้';
  }
  if (reason === 'below_minimum_withdrawal') {
    return minWithdrawal
      ? `จำนวนเงินถอนขั้นต่ำคือ ${money(minWithdrawal)}`
      : 'จำนวนเงินต่ำกว่าเกณฑ์ถอนขั้นต่ำ';
  }
  if (code === 'ERR_CONFIG_NOT_CONFIGURED') {
    return 'ระบบยังไม่เปิดรับคำขอถอนเงินในขณะนี้ กรุณาตรวจสอบสถานะอีกครั้งภายหลัง';
  }
  if (code === 'ERR_TIMEOUT' || code === 'ERR_NETWORK') {
    return 'การเชื่อมต่อขัดข้อง กรุณาตรวจสอบรายการในประวัติก่อนส่งคำขอซ้ำ';
  }
  return 'ไม่สามารถส่งคำขอถอนเงินได้ กรุณาตรวจสอบข้อมูลแล้วลองใหม่อีกครั้ง';
}

export function WalletClient({
  availableSatang: initialAvailable,
  pendingWithdrawalSatang: initialPending = 0,
  heldSatang = 0,
  withdrawalFeeSatang: legacyFeeSatang,
  withdrawalPolicy,
  credits,
  withdrawals: initialWithdrawals,
}: Props) {
  const policy: WithdrawalPolicySummary = withdrawalPolicy ?? {
    ...DEFAULT_DISABLED_POLICY,
    withdrawalFeeSatang: legacyFeeSatang ?? 0,
  };
  const feeSatang = policy.withdrawalFeeSatang;
  const minSatang = policy.minWithdrawalSatang;

  const [availableSatang, setAvailableSatang] = useState(initialAvailable);
  const [pendingSatang, setPendingSatang] = useState(initialPending);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>(initialWithdrawals);

  const [step, setStep] = useState<Step>('channel');
  const [provider, setProvider] = useState<Provider>('PromptPay');
  const [accountRef, setAccountRef] = useState('');
  const [amount, setAmount] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const modal = useRef<HTMLDialogElement>(null);
  const hasActiveWithdrawal = withdrawals.some((w) =>
    (ACTIVE_WITHDRAWAL_STATUSES as readonly string[]).includes(w.status),
  );
  const satang = /^\d+(\.\d{1,2})?$/.test(amount.trim())
    ? Math.round(Number(amount.trim()) * 100)
    : 0;
  const totalDebitSatang = satang + feeSatang;
  const maxWithdrawableSatang = Math.max(0, availableSatang - feeSatang);

  function go(next: Step) {
    setStep(next);
    setError('');
    const dialog = modal.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('h2')?.focus();
  }

  function openWithdrawFlow() {
    if (!policy.enabled || hasActiveWithdrawal) return;
    setAccountRef('');
    setAmount('');
    setSubmittedId(null);
    setIdempotencyKey('');
    go('channel');
  }

  function proceedToReview() {
    const cleanRef = accountRef.trim();
    if (cleanRef.length < 4 || cleanRef.length > 64) {
      setError('กรุณาระบุเลขบัญชีหรือหมายเลขพร้อมเพย์ที่ถูกต้อง (4–64 ตัวอักษร)');
      return;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || satang <= 0) {
      setError('กรุณาระบุจำนวนเงินมากกว่า 0 โดยใช้ทศนิยมไม่เกิน 2 ตำแหน่ง');
      return;
    }
    if (satang < minSatang) {
      setError(`จำนวนเงินถอนขั้นต่ำคือ ${money(minSatang)}`);
      return;
    }
    if (totalDebitSatang > availableSatang) {
      setError(
        `ยอดเงินพร้อมถอนไม่เพียงพอ (ถอนได้สูงสุด ${money(maxWithdrawableSatang)})`,
      );
      return;
    }
    setIdempotencyKey(crypto.randomUUID());
    go('review');
  }

  async function submitWithdrawal() {
    if (submitting || !policy.enabled || !idempotencyKey) return;
    setSubmitting(true);
    setError('');

    const destinationRef = `${provider}:${accountRef.trim()}`;
    const res = await apiRequest<{
      withdrawalId: string;
      amountSatang: number;
      feeSatang: number;
      netPayoutSatang: number;
      status: string;
      createdAt?: string;
    }>('/api/v1/withdrawals', {
      method: 'POST',
      timeoutMs: 15_000,
      headers: {
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        amount_satang: satang,
        destination_ref: destinationRef,
      }),
    });

    setSubmitting(false);

    if (!res.ok) {
      const reason =
        typeof res.error.details?.reason === 'string'
          ? res.error.details.reason
          : undefined;
      const minWd =
        typeof res.error.details?.minWithdrawal === 'number'
          ? res.error.details.minWithdrawal
          : undefined;
      setError(mapWithdrawalError(res.error.code, reason, minWd));
      return;
    }

    const created: Withdrawal = {
      id: res.data.withdrawalId,
      created_at: res.data.createdAt ?? new Date().toISOString(),
      amount_satang: res.data.amountSatang,
      fee_satang: res.data.feeSatang,
      status: res.data.status,
      destination: providers[provider],
    };

    setAvailableSatang((prev) =>
      Math.max(0, prev - (res.data.amountSatang + res.data.feeSatang)),
    );
    setPendingSatang((prev) => prev + res.data.amountSatang + res.data.feeSatang);
    setWithdrawals((prev) =>
      prev.some((w) => w.id === created.id) ? prev : [created, ...prev],
    );
    setSubmittedId(created.id);
    go('submitted');
  }

  const back = (to: Step) => (
    <button
      type="button"
      className="wallet-back"
      disabled={submitting}
      onClick={() => go(to)}
    >
      ← ย้อนกลับ
    </button>
  );

  return (
    <div className="wallet-view">
      <div className="wallet-grid">
        <section className="wallet-balance">
          <h2>ยอดพร้อมถอน</h2>
          <strong>{money(availableSatang)}</strong>
          <div className="wallet-sub-metrics">
            <div>
              <span>ยอดรอโอน</span>
              <b>{money(pendingSatang)}</b>
            </div>
            <div>
              <span>ยอดรอตรวจสอบ</span>
              <b>{money(heldSatang)}</b>
            </div>
          </div>

          <button
            type="button"
            className="wallet-button"
            disabled={!policy.enabled || hasActiveWithdrawal || availableSatang <= 0}
            onClick={openWithdrawFlow}
          >
            {hasActiveWithdrawal
              ? 'มีคำขอถอนรอโอนอยู่แล้ว'
              : 'ขอถอนเงิน'}{' '}
            <Icon name="arrow" size={18} />
          </button>
        </section>

        <section className="wallet-panel wallet-status-panel">
          <h2>สถานะการถอนเงินและยอดคงเหลือ</h2>
          <dl className="wallet-summary-list">
            <div>
              <dt>ยอดพร้อมถอน</dt>
              <dd>{money(availableSatang)}</dd>
            </div>
            <div>
              <dt>ยอดกันไว้รอโอน</dt>
              <dd>{money(pendingSatang)}</dd>
            </div>
            <div>
              <dt>ยอดรอตรวจคุณภาพ / อุทธรณ์</dt>
              <dd>{money(heldSatang)}</dd>
            </div>
            <div>
              <dt>ค่าธรรมเนียมการถอน</dt>
              <dd>{money(feeSatang)}</dd>
            </div>
            {minSatang > 0 && (
              <div>
                <dt>ยอดถอนขั้นต่ำ</dt>
                <dd>{money(minSatang)}</dd>
              </div>
            )}
          </dl>

          {!policy.enabled ? (
            <div className="wallet-gate-notice" role="status">
              <b>การส่งคำขอถอนเงินถูกปิดไว้ชั่วคราว</b>
              <p>
                ระบบอยู่ระหว่างเชื่อมต่อช่องทางการโอนเงินและเกณฑ์การยืนยันตัวตนเจ้าของบัญชีให้ครบถ้วน
                ยอดเงินรางวัลที่ผ่านการตรวจสอบของคุณจะถูกบันทึกไว้ในบัญชีอย่างปลอดภัย
              </p>
            </div>
          ) : hasActiveWithdrawal ? (
            <div className="wallet-gate-notice" role="status">
              <b>มีคำขอถอนเงินอยู่ระหว่างดำเนินการ</b>
              <p>
                ระบบจำกัดการส่งคำขอถอนทีละ 1 รายการเพื่อป้องกันการทำรายการซ้ำ
                คุณสามารถติดตามสถานะได้ในตารางประวัติด้านล่าง
              </p>
            </div>
          ) : (
            <NameWarning />
          )}
        </section>
      </div>

      <WalletHistory credits={credits} withdrawals={withdrawals} />

      <dialog ref={modal} className="wallet-dialog" aria-labelledby="wallet-heading">
        <div className="wallet-between">
          <h2 tabIndex={-1} id="wallet-heading">
            {headings[step]}
          </h2>
          <button
            type="button"
            className="wallet-close"
            aria-label="ปิด"
            disabled={submitting}
            onClick={() => modal.current?.close()}
          >
            ×
          </button>
        </div>

        {step === 'channel' && (
          <>
            <div className="wallet-between">
              <span>ยอดพร้อมถอน</span>
              <b>{money(availableSatang)}</b>
            </div>
            <h3>เลือกช่องทางรับเงิน</h3>
            {(['PromptPay', 'TrueMoney', ...(Object.keys(banks) as (keyof typeof banks)[])] as Provider[]).map(
              (p) => (
                <button
                  key={p}
                  type="button"
                  className="wallet-option"
                  onClick={() => {
                    setProvider(p);
                    go('details');
                  }}
                >
                  <ProviderLogo provider={p} />
                  <span className="wallet-label">{providers[p]}</span>
                  <Icon name="chevron" size={16} />
                </button>
              ),
            )}
            <NameWarning />
          </>
        )}

        {step === 'details' && (
          <>
            <div className="wallet-line wallet-selected">
              <ProviderLogo provider={provider} />
              <b>{providers[provider]}</b>
            </div>
            <div className="wallet-between">
              <span>ยอดพร้อมถอน</span>
              <b>{money(availableSatang)}</b>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                proceedToReview();
              }}
            >
              <label className="td-field">
                {provider in banks ? 'เลขบัญชีธนาคาร' : 'หมายเลขพร้อมเพย์ / เบอร์โทรศัพท์'}
                <input
                  autoComplete="off"
                  placeholder={provider in banks ? 'ระบุเลขบัญชีธนาคาร' : 'ระบุหมายเลขพร้อมเพย์'}
                  value={accountRef}
                  onChange={(e) => setAccountRef(e.target.value)}
                />
              </label>
              <label className="td-field">
                จำนวนเงินที่ต้องการถอน (บาท)
                <input
                  inputMode="decimal"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              {minSatang > 0 && <small>ยอดถอนขั้นต่ำ {money(minSatang)}</small>}
              <button
                type="submit"
                className="wallet-button"
                disabled={availableSatang <= 0}
              >
                ตรวจสอบรายการ
              </button>
            </form>
            {back('channel')}
          </>
        )}

        {step === 'review' && (
          <>
            <div className="wallet-line wallet-selected">
              <ProviderLogo provider={provider} />
              <span className="wallet-label">
                <b>{providers[provider]}</b>
                <small>{accountRef.trim()}</small>
              </span>
            </div>
            <div className="wallet-between">
              <span>จำนวนเงินที่ขอถอน</span>
              <b>{money(satang)}</b>
            </div>
            <div className="wallet-between">
              <span>ค่าธรรมเนียมการถอน</span>
              <b>{money(feeSatang)}</b>
            </div>
            <div className="wallet-between">
              <span>ยอดหักจากกระเป๋าเงินรวม</span>
              <b>{money(totalDebitSatang)}</b>
            </div>
            <div className="wallet-between">
              <span>ยอดสุทธิที่จะได้รับ</span>
              <b>{money(satang)}</b>
            </div>
            <NameWarning />
            <button
              type="button"
              className="wallet-button"
              disabled={submitting}
              aria-busy={submitting || undefined}
              onClick={() => void submitWithdrawal()}
            >
              {submitting ? 'กำลังส่งคำขอถอนเงิน...' : 'ยืนยันส่งคำขอถอนเงิน'}
            </button>
            {back('details')}
          </>
        )}

        {step === 'submitted' && (
          <>
            <div className="wallet-line wallet-selected">
              <ProviderLogo provider={provider} />
              <span className="wallet-label">
                <b>{providers[provider]}</b>
                <small>สถานะ: รอตรวจสอบและดำเนินการโอนเงิน</small>
              </span>
            </div>
            <p>
              ระบบได้รับคำขอถอนเงินจำนวน <b>{money(satang)}</b> เรียบร้อยแล้ว
              และได้กันยอดไว้ในส่วน &ldquo;ยอดรอโอน&rdquo; คุณสามารถติดตามความคืบหน้าได้ในประวัติรายการ
            </p>
            {submittedId && <small>รหัสอ้างอิงคำขอ: {submittedId}</small>}
            <button
              type="button"
              className="wallet-button"
              onClick={() => modal.current?.close()}
            >
              กลับไปหน้ากระเป๋าเงิน
            </button>
          </>
        )}

        {error && <p role="alert">{error}</p>}
      </dialog>
    </div>
  );
}
