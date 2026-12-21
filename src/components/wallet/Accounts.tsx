import { Icon } from '@/components/profile-ui/WorkspaceUI';

export const banks = {
  KBANK: 'กสิกรไทย', SCB: 'ไทยพาณิชย์', KTB: 'กรุงไทย', BBL: 'กรุงเทพ',
};
export const providers = { ...banks, PromptPay: 'พร้อมเพย์', TrueMoney: 'TrueMoney Wallet' };
export type Provider = keyof typeof providers;
export type Account = { provider: Provider; suffix: string };

export function readAccounts(key: string): Account[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(rows)) return [];
    return rows.filter(row => row && typeof row.provider === 'string' &&
      Object.hasOwn(providers, row.provider) && typeof row.suffix === 'string' && /^\d{4}$/.test(row.suffix))
      .map(({ provider, suffix }) => ({ provider, suffix }));
  } catch {
    return [];
  }
}

export function ProviderLogo({ provider }: { provider: Provider }) {
  return <span className="wallet-logo" aria-hidden="true"
    style={{ backgroundImage: 'url(/wallet/' + provider + '.png)' }} />;
}

export function AccountInfo({ account }: { account: Account }) {
  return <>
    <ProviderLogo provider={account.provider} />
    <span className="wallet-label"><b>{providers[account.provider]}</b>
      <small>••• ••• {account.suffix}</small>
    </span>
  </>;
}

export function Accounts({ accounts, choose, add }: {
  accounts: Account[]; choose: (account: Account) => void; add: () => void;
}) {
  return <>
    {accounts.map((account, index) => (
      <button key={account.provider + account.suffix} className="wallet-option" onClick={() => choose(account)}>
        <AccountInfo account={account} />
        {!index && <span className="wallet-tag">บัญชีหลัก</span>}
        <Icon name="chevron" size={16} />
      </button>
    ))}
    <button className="wallet-add" onClick={add}><span aria-hidden="true">+</span>เพิ่มช่องทางการรับเงิน</button>
  </>;
}

export function NameWarning() {
  return <div className="wallet-warning">
    <Icon name="privacy" size={19} />
    <span><b>ตรวจสอบชื่อบัญชีก่อนถอนเงิน</b>
      ชื่อเจ้าของบัญชีรับเงินต้องตรงกับชื่อบนบัตรประชาชนที่ใช้ยืนยันตัวตนกับ TobDee
    </span>
  </div>;
}
