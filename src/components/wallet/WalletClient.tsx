'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { Accounts, AccountInfo, banks, NameWarning, ProviderLogo, providers, readAccounts,
  type Account, type Provider } from './Accounts';
import { WalletHistory, money, type Entry, type Withdrawal } from './WalletHistory';
import './wallet.css';

const headings = {
  select: 'ถอนเงิน', channels: 'เพิ่มช่องทางการรับเงิน', banks: 'เลือกธนาคาร',
  setup: 'ตั้งค่าบัญชีรับเงิน', manage: 'จัดการบัญชีรับเงิน', remove: 'นำบัญชีออก?',
  amount: 'ระบุจำนวนเงิน', review: 'ตรวจสอบรายการ', done: 'ถอนเงินจำลองสำเร็จ',
};
type Step = keyof typeof headings;
type Props = { userId: string; availableSatang: number; credits: Entry[]; withdrawals: Withdrawal[] };

export function WalletClient({ userId, availableSatang, credits, withdrawals }: Props) {
  const key = 'tobdee:wallet:demo:' + userId;
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [memoryOnly, setMemoryOnly] = useState(false);
  const [step, setStep] = useState<Step>('select');
  const [withdrawing, setWithdrawing] = useState(false);
  const [account, setAccount] = useState<Account>({ provider: 'KBANK', suffix: '' });
  const [amount, setAmount] = useState('');
  const [simulated, setSimulated] = useState<Withdrawal[]>([]);
  const [error, setError] = useState('');
  const modal = useRef<HTMLDialogElement>(null);
  const balance = availableSatang - simulated.reduce((sum, tx) => sum + tx.amount_satang, 0);
  const satang = Math.round(Number(amount) * 100);

  useEffect(() => {
    const sync = () => setAccounts(readAccounts(key));
    sync();
    function refresh(event: StorageEvent) {
      if (event.key === key || event.key === null) sync();
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [key]);

  function save(next: Account[]) {
    setAccounts(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setMemoryOnly(false);
    } catch {
      setMemoryOnly(true);
    }
  }

  function go(next: Step) {
    setStep(next);
    setError('');
    const dialog = modal.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('h2')?.focus();
  }

  function setup(provider: Provider) {
    setAccount({ provider, suffix: '' });
    go('setup');
  }

  function makePrimary() {
    if (!/^\d{4}$/.test(account.suffix)) return setError('กรุณาระบุเลขตัวอย่างให้ครบ 4 หลัก');
    save([account, ...accounts.filter(a => a.provider !== account.provider || a.suffix !== account.suffix)]);
    if (withdrawing) go('select');
    else modal.current?.close();
  }

  function review() {
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || satang <= 0 || satang > balance) {
      return setError('ระบุจำนวนเงินมากกว่า 0 และไม่เกินยอดคงเหลือ โดยใช้ทศนิยมไม่เกิน 2 ตำแหน่ง');
    }
    go('review');
  }

  function finish() {
    // Preview only. Never submit a payout or modify the server ledger.
    setSimulated(prev => [{
      id: crypto.randomUUID(), created_at: new Date().toISOString(), amount_satang: satang,
      status: 'SIMULATED', fee_satang: 0, destination: providers[account.provider],
    }, ...prev]);
    go('done');
  }

  const balanceLine = <div className="wallet-between"><span>ยอดเงินคงเหลือ</span><b>{money(balance)}</b></div>;
  const selected = <div className="wallet-line wallet-selected"><AccountInfo account={account} /></div>;
  const back = (to: Step) => <button className="wallet-back" onClick={() => go(to)}>← ย้อนกลับ</button>;
  const storageWarning = memoryOnly && <p role="status">เบราว์เซอร์บันทึกไม่ได้ บัญชีตัวอย่างจะอยู่ถึงเมื่อปิดหรือรีโหลดหน้านี้</p>;

  return <div className="wallet-view">
    <div className="wallet-grid">
      <section className="wallet-balance">
        <h2>ยอดเงินที่ถอนได้ (จำลอง)</h2>
        <strong>{money(balance)}</strong>
        <button className="wallet-button" onClick={() => { setWithdrawing(true); go('select'); }}>
          ถอนเงิน <Icon name="arrow" size={18} />
        </button>
      </section>
      <section className="wallet-panel wallet-accounts">
        <h2>บัญชีรับเงิน</h2>
        <Accounts accounts={accounts}
          add={() => { setWithdrawing(false); go('channels'); }}
          choose={a => { setWithdrawing(false); setAccount(a); go('manage'); }} />
        {storageWarning}
      </section>
    </div>
    <WalletHistory credits={credits} withdrawals={[...simulated, ...withdrawals]} />
    <dialog ref={modal} className="wallet-dialog" aria-labelledby="wallet-heading">
      <div className="wallet-between">
        <h2 tabIndex={-1} id="wallet-heading">{headings[step]}</h2>
        <button className="wallet-close" aria-label="ปิด" onClick={() => modal.current?.close()}>×</button>
      </div>
      {step === 'select' && <>
        {balanceLine}
        <h3>เลือกบัญชีรับเงิน</h3>
        <Accounts accounts={accounts} add={() => go('channels')} choose={a => {
          setAccount(a); setAmount(''); go('amount');
        }} />
        {storageWarning}
        <NameWarning />
      </>}
      {step === 'channels' && <>
        <button className="wallet-option" onClick={() => go('banks')}>
          <span className="wallet-symbol"><Icon name="wallet" /></span>
          <span className="wallet-label">บัญชีธนาคาร<small>กสิกรไทย · ไทยพาณิชย์ · กรุงไทย · กรุงเทพ</small></span>
          <Icon name="chevron" size={16} />
        </button>
        {(['PromptPay', 'TrueMoney'] as const).map(p =>
          <button key={p} className="wallet-option" onClick={() => setup(p)}>
            <ProviderLogo provider={p} /><span className="wallet-label">{providers[p]}</span>
            <Icon name="chevron" size={16} />
          </button>)}
        {withdrawing && back('select')}
      </>}
      {step === 'banks' && <>
        {(Object.keys(banks) as (keyof typeof banks)[]).map(p =>
          <button key={p} className="wallet-option" onClick={() => setup(p)}>
            <ProviderLogo provider={p} /><span className="wallet-label">{banks[p]}</span>
            <Icon name="chevron" size={16} />
          </button>)}
        {back('channels')}
      </>}
      {step === 'setup' && <>
        <div className="wallet-line wallet-selected"><ProviderLogo provider={account.provider} />
          <b>{providers[account.provider]}</b></div>
        <NameWarning />
        <form onSubmit={e => { e.preventDefault(); makePrimary(); }}>
          <label className="td-field">{account.provider in banks ? 'เลขบัญชี' : 'เบอร์โทรศัพท์'}ตัวอย่าง 4 หลักสุดท้าย
            <input inputMode="numeric" autoComplete="off" maxLength={4} placeholder="เช่น 4821" value={account.suffix}
              onChange={e => setAccount({ ...account, suffix: e.target.value.replace(/\D/g, '') })} />
          </label>
          <small>ใช้เลขสมมติเท่านั้น บัญชีนี้จะเป็นบัญชีหลักของคุณในเบราว์เซอร์นี้</small>
          <button className="wallet-button" type="submit">บันทึกเป็นบัญชีหลัก</button>
        </form>
        {back(account.provider in banks ? 'banks' : 'channels')}
      </>}
      {step === 'manage' && <>
        {selected}
        {accounts[0] !== account && <button className="wallet-button" onClick={makePrimary}>ตั้งเป็นบัญชีหลัก</button>}
        <button className="wallet-back" onClick={() => go('remove')}>นำบัญชีออก</button>
      </>}
      {step === 'remove' && <>
        {selected}
        <p>บัญชีนี้จะถูกนำออกจากรายการรับเงินที่บันทึกไว้ในเบราว์เซอร์นี้</p>
        <div className="wallet-between">
          <button className="wallet-button wallet-danger" onClick={() => {
            save(accounts.filter(a => a.provider !== account.provider || a.suffix !== account.suffix));
            modal.current?.close();
          }}>นำบัญชีออก</button>
          <button className="wallet-back" onClick={() => go('manage')}>ยกเลิก</button>
        </div>
      </>}
      {step === 'amount' && <>
        {selected}{balanceLine}
        <form onSubmit={e => { e.preventDefault(); review(); }}>
          <label className="td-field">จำนวนเงิน (บาท)
            <input inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
          {balance <= 0 && <small>ยังไม่มียอดเงินสำหรับถอน</small>}
          <button className="wallet-button" disabled={balance <= 0}>ตรวจสอบรายการ</button>
        </form>
        {back('select')}
      </>}
      {step === 'review' && <>
        {selected}
        <div className="wallet-between">ค่าธรรมเนียมจำลอง <b>฿0.00</b></div>
        <div className="wallet-between">ยอดที่จะได้รับ <b>{money(satang)}</b></div>
        <NameWarning />
        <button className="wallet-button" onClick={finish}>ยืนยันการถอนเงินจำลอง</button>
        {back('amount')}
      </>}
      {step === 'done' && <>
        {selected}<p>จำลองการถอน {money(satang)} แล้ว ยอดและรายการจำลองจะรีเซ็ตเมื่อโหลดหน้าใหม่</p>
        <button className="wallet-button" onClick={() => modal.current?.close()}>กลับกระเป๋าเงิน</button>
      </>}
      {error && <p role="alert">{error}</p>}
      <small className="wallet-demo">โหมดทดลอง · ไม่มีการโอนเงินจริง</small>
    </dialog>
  </div>;
}
