'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { activeProjectIdOf, areaOf, homes, sharedPath, workPath, type Area } from '@/lib/workspace';
import { usePathname, useSearchParams } from 'next/navigation';
import { isTrackableNavigationLink } from '@/components/ui/navigation-utils';
import { NavLoadingDots } from '@/components/ui/NavLoadingDots';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { LogoutButton } from '@/components/auth/LogoutButton';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { NotificationCenter } from '@/components/notifications/NotificationCenter';
import { ThemeToggleItem } from '@/components/theme/ThemeToggleItem';
import { Icon, type IconName } from './WorkspaceUI';
import './workspace.css';
import './respondent.css';

interface NavItem {
  key: IconName;
  label: string;
  href: string;
  short?: string;
}

interface ProfileShellProps {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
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
    { key: 'projects', label: 'แบบสอบถามของฉัน', short: 'โครงการ', href: '/my-surveys' },
    { key: 'create', label: 'สร้างแบบสอบถาม', short: 'สร้าง', href: '/my-surveys/create' },
    { key: 'analytics', label: 'ผลลัพธ์และสถิติ', short: 'สถิติ', href: '/my-surveys/analytics' },
    { key: 'wallet', label: 'งบประมาณ', short: 'งบ', href: '/my-surveys/billing' },
  ],
};
const rewards: NavItem = { key: 'wallet', label: 'กระเป๋าเงิน', href: '/wallet' };
const account: NavItem[] = [
  { key: 'profile', label: 'โปรไฟล์', href: '/profile' },
  { key: 'privacy', label: 'ความเป็นส่วนตัว', href: '/privacy-settings' },
  { key: 'kyc', label: 'สถานะยืนยันตัวตน', href: '/kyc' },
];

function projectSubMenu(projectId: string): NavItem[] {
  const base = `/my-surveys/${encodeURIComponent(projectId)}`;
  return [
    { key: 'overview', label: 'ภาพรวม', short: 'ภาพรวม', href: base },
    { key: 'create', label: 'ออกแบบคำถาม', short: 'คำถาม', href: `${base}/edit` },
    { key: 'responses', label: 'คำตอบที่ได้รับ', short: 'คำตอบ', href: `${base}/responses` },
    { key: 'analytics', label: 'วิเคราะห์รายข้อ', short: 'วิเคราะห์', href: `${base}/analytics` },
    { key: 'settings', label: 'ตั้งค่าและเผยแพร่', short: 'ตั้งค่า', href: `${base}/settings` },
  ];
}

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

export function ProfileShell({ userId, displayName, avatarUrl, isBackOffice, children }: ProfileShellProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchStr = searchParams.toString();
  const task = workPath(pathname, searchParams.get('from'));
  const area = areaOf(task) ?? 'answer';
  const otherPage = useOtherPage(userId, area, task);
  const answering = area === 'answer';
  const activeProjectId = !answering ? activeProjectIdOf(pathname) : null;
  const projectNav = activeProjectId ? projectSubMenu(activeProjectId) : [];

  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const pendingTimer = useRef<number | null>(null);

  useEffect(() => {
    setPendingHref(null);
    if (pendingTimer.current !== null) {
      window.clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    }
  }, [pathname, searchStr]);

  useEffect(() => {
    return () => {
      if (pendingTimer.current !== null) {
        window.clearTimeout(pendingTimer.current);
      }
    };
  }, []);

  function startNav(
    event: React.MouseEvent<HTMLAnchorElement>,
    targetHref: string,
  ) {
    if (
      !isTrackableNavigationLink(
        {
          href: targetHref,
          defaultPrevented: event.defaultPrevented,
          button: event.button,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
        },
        window.location.href,
      )
    ) {
      return;
    }
    if (pendingHref === targetHref) {
      event.preventDefault();
      return;
    }
    setPendingHref(targetHref);
    if (pendingTimer.current !== null) {
      window.clearTimeout(pendingTimer.current);
    }
    pendingTimer.current = window.setTimeout(() => {
      setPendingHref(null);
      pendingTimer.current = null;
    }, 9000);
  }

  const compactHeader = answering
    ? menus.answer.concat(rewards).some(item => item.href === pathname)
    : menus.collect.some(item => item.href === pathname) && pathname !== '/my-surveys/create';

  const headerTitle =
    pathname === '/surveys' ? 'แบบสอบถาม'
      : pathname === '/history' ? 'ประวัติการตอบ'
        : pathname === '/wallet' ? rewards.label
          : pathname === '/my-surveys' ? 'แบบสอบถามของฉัน'
            : pathname === '/my-surveys/analytics' ? 'ผลลัพธ์และสถิติ'
              : pathname === '/my-surveys/billing' ? 'งบประมาณ'
                : 'ภาพรวมของฉัน';

  const profile = useRef<HTMLDetailsElement>(null);
  const mobileMore = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function closeOutside(event: Event) {
      if (!(event.target instanceof Node)) return;
      const menu = profile.current;
      if (menu?.open && !menu.contains(event.target)) menu.open = false;
      const mobile = mobileMore.current;
      if (mobile?.open && !mobile.contains(event.target)) mobile.open = false;
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, []);

  const itemLink = ({ key, label, href, short }: NavItem) => {
    const projectParent = key === 'projects' && Boolean(activeProjectId);
    const target = sharedPath(href, task);
    const isPending = pendingHref === target;
    return (
      <Link key={'nav:' + href} href={target}
        prefetch={target.includes('?') ? false : undefined}
        aria-current={pathname === href ? 'page' : projectParent ? 'location' : undefined}
        aria-busy={isPending || undefined}
        data-pending={isPending ? 'true' : undefined}
        data-nav-label={label}
        onClick={(e) => startNav(e, target)}>
        <Icon name={key} />
        {short ? <><span className="td-wide">{label}</span><span className="td-small">{short}</span></> : <span>{label}</span>}
        {isPending && <NavLoadingDots variant="rail" />}
      </Link>
    );
  };

  const accountLinks = (
      <div className="td-secondary" role="group" aria-label="บัญชีร่วม">
        <p className="td-muted">ตั้งค่าบัญชี</p>
        <ThemeToggleItem />
        {account.map(itemLink)}
        {isBackOffice && (
          <Link
            href="/admin"
            data-pending={pendingHref === '/admin' ? 'true' : undefined}
            data-nav-label="ผู้ดูแลระบบ"
            aria-busy={pendingHref === '/admin' || undefined}
            onClick={(e) => startNav(e, '/admin')}
          >
            <Icon name="privacy" />
            <span>ผู้ดูแลระบบ</span>
            {pendingHref === '/admin' && <NavLoadingDots variant="rail" />}
          </Link>
        )}
        <LogoutButton dotsVariant="rail" />
      </div>
  );
  const secondary = <>{answering && itemLink(rewards)}{accountLinks}</>;

  const profileMenu = (
    <details
      className="td-profile-menu"
      ref={profile}
      key={'profile:' + pathname}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false;
          event.currentTarget.querySelector('summary')?.focus();
        }
      }}
    >
      <summary aria-label={'บัญชีของฉัน ' + displayName}>
        <span aria-hidden="true">
          <UserAvatar
            seed={userId}
            name={displayName}
            src={avatarUrl}
            size={38}
            decorative
            className="td-rail-avatar"
          />
        </span>
        <b className="truncate">{displayName}</b>
        <Icon name="chevron" size={17} />
      </summary>
      {accountLinks}
    </details>
  );

  const returnLabel =
    pathname !== task
      ? task === '/my-surveys/create'
        ? 'กลับไปสร้างแบบสอบถาม'
        : task === '/my-surveys/analytics'
          ? 'กลับไปผลลัพธ์และสถิติ'
          : task === '/my-surveys/billing'
            ? 'กลับไปงบประมาณ'
            : task.endsWith('/edit')
              ? 'กลับไปแก้ไขแบบสอบถาม'
              : task.endsWith('/responses')
                ? 'กลับไปคำตอบที่ได้รับ'
                : task.endsWith('/settings')
                  ? 'กลับไปตั้งค่าและเผยแพร่'
                  : task.startsWith('/my-surveys/')
                    ? 'กลับไปที่แบบสอบถาม'
                    : 'กลับไป' +
                      [...menus[area], rewards].find((item) => item.href === task)?.label
      : null;

  return (
    <div className="td-work td-respondent">
      <a className="td-skip" href="#workspace">ข้ามไปเนื้อหาหลัก</a>
      <header className="td-bar" data-compact={compactHeader ? 'true' : 'false'}>
        <div className="td-width">
          <Link className="td-header-brand" href={homes[area]}>
            <span className="td-brand-symbol-wrap">
              <BrandLogo variant="symbol" className="h-8 w-8 object-contain" />
            </span>
            <span className="td-brand-lockup-wrap">
              <BrandLogo className="h-7 w-auto sm:h-9" />
            </span>
            <span className="sr-only">หน้าแรก</span>
          </Link>
          {compactHeader ? (
            <h1>{headerTitle}</h1>
          ) : returnLabel ? (
            <Link
              className="td-back-link"
              href={task}
              data-pending={pendingHref === task ? 'true' : undefined}
              data-nav-label={returnLabel}
              onClick={(e) => startNav(e, task)}
            >
              <span>← {returnLabel}</span>
              {pendingHref === task && <NavLoadingDots variant="dark" />}
            </Link>
          ) : null}
          <div className="td-account">
            <NotificationCenter userId={userId} />
            <nav className="td-switch" aria-label="สลับพื้นที่">
              {(() => {
                const answerHref = answering ? task : otherPage;
                const collectHref = answering ? otherPage : task;
                const answerPending = !answering && pendingHref === answerHref;
                const collectPending = answering && pendingHref === collectHref;
                return (
                  <>
                    <Link
                      href={answerHref}
                      aria-current={answering ? 'true' : undefined}
                      data-pending={answerPending ? 'true' : undefined}
                      data-nav-label="โหมดผู้ตอบ"
                      aria-busy={answerPending || undefined}
                      onClick={(e) => startNav(e, answerHref)}
                    >
                      <span>ผู้ตอบ</span>
                      {answerPending && <NavLoadingDots variant="inline" />}
                    </Link>
                    <Link
                      href={collectHref}
                      aria-current={!answering ? 'true' : undefined}
                      data-pending={collectPending ? 'true' : undefined}
                      data-nav-label="โหมดผู้เก็บข้อมูล"
                      aria-busy={collectPending || undefined}
                      onClick={(e) => startNav(e, collectHref)}
                    >
                      <span>ผู้เก็บข้อมูล</span>
                      {collectPending && <NavLoadingDots variant="inline" />}
                    </Link>
                  </>
                );
              })()}
            </nav>
          </div>
        </div>
      </header>
      <div className="td-width td-layout" data-compact={compactHeader ? 'true' : 'false'}>
        <nav className="td-nav" data-area={area} aria-label={answering ? 'เมนูตอบ' : 'เมนูเก็บข้อมูล'}>
          <Link className="td-rail-brand" href={homes[area]}>
            <BrandLogo inverted className="h-10 w-auto" />
          </Link>
          {menus[area].map(itemLink)}
          {answering ? <div key="rail-answer" className="td-wide td-rail-rest">
            {itemLink(rewards)}
            {profileMenu}
          </div> : (
            <div key="rail-collect" className="td-wide td-rail-rest">
              {projectNav.length > 0 && (
                <div className="td-nav-section" role="group" aria-label="จัดการแบบสอบถามนี้">
                  <p className="td-nav-section-title">จัดการแบบสอบถามนี้</p>
                  {projectNav.map((item) => {
                    const isPending = pendingHref === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={pathname === item.href ? 'page' : undefined}
                        aria-busy={isPending || undefined}
                        data-pending={isPending ? 'true' : undefined}
                        data-nav-label={item.label}
                        onClick={(e) => startNav(e, item.href)}
                      >
                        <Icon name={item.key} size={19} />
                        <span>{item.label}</span>
                        {isPending && <NavLoadingDots variant="rail" />}
                      </Link>
                    );
                  })}
                </div>
              )}
              {profileMenu}
            </div>
          )}
          <details key={pathname + task} ref={mobileMore} className="td-small"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}
          >
            <summary><Icon name="more" /><span>เพิ่มเติม</span></summary>
            <div className="td-more">{secondary}</div>
          </details>
        </nav>
        <main
          id="workspace"
          tabIndex={-1}
          className="min-w-0"
          data-nav-pending={pendingHref ? 'true' : undefined}
        >
          {projectNav.length > 0 && (
            <nav className="td-project-mobile-nav" aria-label="เมนูภายในโครงการ">
              {projectNav.map((item) => {
                const isPending = pendingHref === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={pathname === item.href ? 'page' : undefined}
                    aria-busy={isPending || undefined}
                    data-pending={isPending ? 'true' : undefined}
                    data-nav-label={item.label}
                    onClick={(e) => startNav(e, item.href)}
                  >
                    <Icon name={item.key} size={16} />
                    <span>{item.short ?? item.label}</span>
                    {isPending && <NavLoadingDots variant="inline" />}
                  </Link>
                );
              })}
            </nav>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
