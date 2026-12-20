'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { logoutAction } from '@/features/auth/actions';
import { TobDeeWordmark } from '@/components/selling-replica/components/Icons';
import { Icon, type IconName } from './WorkspaceUI';
import './workspace.css';

export interface NavItem {
  key: IconName;
  label: string;
  href: string;
  short?: string;
}

interface ProfileShellProps {
  role: 'respondent' | 'researcher';
  navItems: readonly NavItem[];
  displayName: string;
  isBackOffice: boolean;
  children: React.ReactNode;
}

export function ProfileShell({ role, navItems, displayName, isBackOffice, children }: ProfileShellProps) {
  const pathname = usePathname();
  const label = role === 'respondent' ? 'ผู้ตอบแบบสอบถาม' : 'ผู้เก็บข้อมูล';
  const itemLink = ({ key, label, href, short }: NavItem) => (
    <Link key={key} href={href} aria-current={pathname === href ? 'page' : undefined}>
      <Icon name={key} />
      {short ? <><span className="td-wide">{label}</span><span className="td-small">{short}</span></> : label}
    </Link>
  );

  const secondary = (
    <>
      {navItems.slice(3).map(itemLink)}
      {isBackOffice && <Link href="/admin"><Icon name="privacy" />ผู้ดูแลระบบ</Link>}
      <form action={logoutAction}>
        <button type="submit"><Icon name="logout" />ออกจากระบบ</button>
      </form>
    </>
  );

  return (
    <div className="td-work">
      <a className="td-skip" href="#workspace">ข้ามไปเนื้อหาหลัก</a>
      <header className="td-bar">
        <div className="td-width">
          <Link href={navItems[0].href} aria-label="หน้าแรก ตอบดี TobDee"><TobDeeWordmark /></Link>
          <div className="td-account">
            <span className="td-wide truncate">{displayName}</span>
            <span>{label}</span>
            <Link className="td-outline" href={'/choose-role?switch=1&from=' + role}>
              <Icon name="switch" size={18} />สลับบทบาท
            </Link>
          </div>
        </div>
      </header>
      <div className="td-width td-layout">
        <nav className="td-nav" aria-label={'เมนู' + label}>
          {navItems.slice(0, 3).map(itemLink)}
          <div className="td-wide td-secondary">{secondary}</div>
          <details key={pathname} className="td-small"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}
          >
            <summary><Icon name="more" />เพิ่มเติม</summary>
            <div className="td-more">{secondary}</div>
          </details>
        </nav>
        <main id="workspace" tabIndex={-1} className="min-w-0">
          <div className="td-sandbox">
            <strong>Sandbox / Mock</strong>
            <span>ยังไม่เปิดยืนยันตัวตนด้วยบัตรหรือใช้เงินจริง</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
