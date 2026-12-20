'use client';

import Link from 'next/link';
import { useEffect, useSyncExternalStore } from 'react';
import { areaOf, homes, sharedPath, workPath, type Area } from '@/lib/workspace';
import { usePathname, useSearchParams } from 'next/navigation';
import { logoutAction } from '@/features/auth/actions';
import { TobDeeWordmark } from '@/components/selling-replica/components/Icons';
import { Icon, type IconName } from './WorkspaceUI';
import './workspace.css';

interface NavItem {
  key: IconName;
  label: string;
  href: string;
  short?: string;
}

interface ProfileShellProps {
  userId: string;
  displayName: string;
  isBackOffice: boolean;
  children: React.ReactNode;
}

const menus: Record<Area, NavItem[]> = {
  answer: [
    { key: 'home', label: 'หน้าแรก', href: '/dashboard' },
    { key: 'surveys', label: 'แบบสอบถาม', href: '/surveys' },
    { key: 'history', label: 'ประวัติการตอบ', short: 'ประวัติ', href: '/history' },
  ],
  collect: [
    { key: 'projects', label: 'โครงการของฉัน', short: 'โครงการ', href: '/my-surveys' },
    { key: 'create', label: 'สร้างโครงการ', href: '/my-surveys/create' },
  ],
};
const rewards: NavItem = { key: 'wallet', label: 'รางวัลทดลอง', href: '/wallet' };
const account: NavItem[] = [
  { key: 'profile', label: 'โปรไฟล์', href: '/profile' },
  { key: 'privacy', label: 'ความเป็นส่วนตัว', href: '/privacy-settings' },
  { key: 'kyc', label: 'สถานะยืนยันตัวตน', href: '/kyc' },
];

// Only this tab writes these keys, on navigation. The URL always wins over storage.
const subscribe = () => () => {};
function useOtherPage(userId: string, current: Area, task: string) {
  const other = current === 'answer' ? 'collect' : 'answer';
  const prefix = 'tobdee:workspace:' + userId + ':';
  useEffect(() => {
    try {
      sessionStorage.setItem(prefix + current, task);
    } catch { /* Storage is optional in private browsing. */ }
  }, [prefix, current, task]);
  return useSyncExternalStore(subscribe, () => {
    try {
      const last = sessionStorage.getItem(prefix + other);
      if (last && areaOf(last) === other) return last;
    } catch { /* Use the area home instead. */ }
    return homes[other];
  }, () => homes[other]);
}

export function ProfileShell({ userId, displayName, isBackOffice, children }: ProfileShellProps) {
  const pathname = usePathname();
  const task = workPath(pathname, useSearchParams().get('from'));
  const area = areaOf(task) ?? 'answer';
  const otherPage = useOtherPage(userId, area, task);
  const answering = area === 'answer';
  const itemLink = ({ key, label, href, short }: NavItem) => {
    const project = key === 'projects' && pathname.startsWith('/my-surveys/') && pathname !== '/my-surveys/create';
    const target = sharedPath(href, task);
    return (
      <Link key={key} href={target}
        prefetch={target.includes('?') ? false : undefined}
        aria-current={pathname === href ? 'page' : project ? 'location' : undefined}>
        <Icon name={key} />
        {short ? <><span className="td-wide">{label}</span><span className="td-small">{short}</span></> : label}
      </Link>
    );
  };

  const secondary = (
    <>
      {answering && itemLink(rewards)}
      <div className="td-secondary" role="group" aria-label="บัญชีร่วม">
        <p className="td-muted">ตั้งค่าบัญชี</p>
        {account.map(itemLink)}
        {isBackOffice && <Link href="/admin"><Icon name="privacy" />ผู้ดูแลระบบ</Link>}
        <form action={logoutAction}>
          <button type="submit"><Icon name="logout" />ออกจากระบบ</button>
        </form>
      </div>
    </>
  );

  return (
    <div className="td-work">
      <a className="td-skip" href="#workspace">ข้ามไปเนื้อหาหลัก</a>
      <header className="td-bar">
        <div className="td-width">
          <Link href={homes[area]}><TobDeeWordmark /><span className="sr-only">หน้าแรก</span></Link>
          <div className="td-account">
            <span className="td-wide truncate">{displayName}</span>
            <nav className="td-switch" aria-label="สลับพื้นที่">
              <Link href={answering ? task : otherPage} aria-current={answering ? 'true' : undefined}>ตอบ</Link>
              <Link href={answering ? otherPage : task} aria-current={!answering ? 'true' : undefined}>เก็บข้อมูล</Link>
            </nav>
          </div>
        </div>
      </header>
      <div className="td-width td-layout">
        <nav className="td-nav" data-area={area} aria-label={answering ? 'เมนูตอบ' : 'เมนูเก็บข้อมูล'}>
          {menus[area].map(itemLink)}
          <div className="td-wide">{secondary}</div>
          <details key={pathname + task} className="td-small"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}
          >
            <summary><Icon name="more" />{answering ? 'เพิ่มเติม' : 'บัญชี'}</summary>
            <div className="td-more">{secondary}</div>
          </details>
        </nav>
        <main id="workspace" tabIndex={-1} className="min-w-0">
          {pathname !== task && (
            <Link className="td-link" href={task}>
              ← {task === '/my-surveys/create' ? 'กลับไปสร้างโครงการ'
                : task.endsWith('/edit') ? 'กลับไปแก้ไขแบบสอบถาม'
                : task.startsWith('/my-surveys/') ? 'กลับไปที่โครงการ'
                : 'กลับไป' + [...menus[area], rewards].find(item => item.href === task)?.label}
            </Link>
          )}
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
