import Link from 'next/link';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';
import {
  getLegalOperatorInfo,
  noticeUpdatedDateTh,
  noticeVersion,
} from '@/lib/legal';
import { PublicFooter } from './PublicFooter';
import { PublicNav } from './PublicNav';

type Props = {
  title: string;
  summary: string;
  sections: [string, ...string[]][];
  relatedLinks?: ReadonlyArray<{ href: string; label: string }>;
};

export async function PolicyPage({ title, summary, sections, relatedLinks }: Props) {
  const ctx = await getAuthenticatedContext();
  const home = ctx ? await resolvePostAuthRoute(ctx.userId, undefined, ctx.roles) : '/';
  const operator = getLegalOperatorInfo();

  return (
    <div className="min-h-screen bg-[var(--td-canvas)] text-[var(--td-ink)]">
      <a
        href="#policy"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--td-surface)] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-[var(--td-ink)] focus:shadow-md focus:ring-2 focus:ring-[var(--td-emerald-ink)]"
      >
        ข้ามไปเนื้อหา
      </a>
      <PublicNav
        mode="auth"
        logoHref={home}
        secondaryHref={home}
        secondaryLabel={ctx ? 'กลับเข้าสู่แอป' : 'กลับหน้าแรก'}
      />
      <main id="policy" tabIndex={-1} className="mx-auto max-w-[840px] px-4 py-8 sm:py-12">
        <article className="rounded-3xl border border-[var(--td-line)] bg-white p-5 leading-8 sm:p-10">
          <header className="space-y-3">
            <p className="text-sm font-semibold text-[var(--td-emerald-ink)]">
              {operator.serviceName} · เวอร์ชัน {noticeVersion} · {noticeUpdatedDateTh}
            </p>
            <h1 className="text-2xl font-bold leading-snug sm:text-3xl">{title}</h1>
            <p>{summary}</p>
          </header>

          <nav aria-label="ในหน้านี้" className="my-6 rounded-2xl bg-[var(--td-tint)] p-4 text-[var(--td-emerald-ink)]">
            <ol className="list-decimal pl-6">
              {sections.map(([heading], index) => (
                <li key={heading}>
                  <a className="inline-flex min-h-[36px] items-center underline underline-offset-4" href={'#section-' + index}>
                    {heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {sections.map(([heading, ...paragraphs], index) => (
            <section key={heading} id={'section-' + index} tabIndex={-1} className="mt-7 scroll-mt-6 space-y-2">
              <h2 className="text-xl font-bold">{heading}</h2>
              {paragraphs.map((text) => (
                <p className="text-[var(--td-ink)]" key={text}>
                  {text}
                </p>
              ))}
            </section>
          ))}

          {relatedLinks && relatedLinks.length > 0 && (
            <div className="mt-8 rounded-2xl border border-[var(--td-line)] bg-[var(--td-canvas)] p-4 text-sm">
              <p className="font-semibold text-[var(--td-ink)]">เอกสารและหน้าที่เกี่ยวข้อง</p>
              <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0 font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4">
                {relatedLinks.map((item) => (
                  <Link key={item.href} href={item.href} className="inline-flex min-h-[44px] items-center">
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <aside className="mt-8 space-y-2 border-t border-[var(--td-line)] pt-5 text-sm leading-7">
            <h2 className="text-lg font-semibold">ผู้ดำเนินการและช่องทางติดต่อ</h2>
            <p>
              บริการ: {operator.serviceName} · แพลตฟอร์มแบบสอบถามออนไลน์ · {operator.siteHost}
            </p>
            {operator.operatorName && (
              <p>ผู้ดำเนินการ: {operator.operatorName}</p>
            )}
            {operator.supportEmail && (
              <p>
                อีเมลติดต่อ (ใช้ได้โดยไม่ต้องเข้าสู่ระบบ):{' '}
                <a
                  className="font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4"
                  href={`mailto:${operator.supportEmail}`}
                >
                  {operator.supportEmail}
                </a>
              </p>
            )}
            {operator.supportContactUrl && (
              <p>
                ช่องทางติดต่อสาธารณะ:{' '}
                <a
                  className="font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4"
                  href={operator.supportContactUrl}
                  rel="noopener noreferrer"
                >
                  {operator.supportContactUrl}
                </a>
              </p>
            )}
            <p>
              หากไม่สามารถเข้าสู่ระบบได้ด้วยอีเมลและรหัสผ่าน คุณสามารถรีเซ็ตรหัสผ่านได้โดยตรงที่หน้าลืมรหัสผ่าน
              หรือจัดการสิทธิบัญชี ประวัติการอุทธรณ์ และคำขอลบข้อมูลได้จากเมนูด้านล่างเมื่อเข้าสู่ระบบแล้ว
            </p>
            <div className="flex flex-wrap gap-x-5 gap-y-0 font-semibold text-[var(--td-emerald-ink)] underline underline-offset-4">
              <Link href="/forgot-password" className="inline-flex min-h-[44px] items-center">ลืมรหัสผ่าน / กู้คืนการเข้าสู่ระบบ</Link>
              <Link href="/history" className="inline-flex min-h-[44px] items-center">ประวัติคำตอบและการอุทธรณ์</Link>
              <Link href="/privacy-settings" className="inline-flex min-h-[44px] items-center">จัดการคำขอลบข้อมูล</Link>
              <Link href="/refund" className="inline-flex min-h-[44px] items-center">นโยบายการคืนเงิน</Link>
              <Link href={ctx ? home : '/login'} className="inline-flex min-h-[44px] items-center">
                {ctx ? 'กลับเข้าสู่แอป' : 'เข้าสู่ระบบ'}
              </Link>
            </div>
          </aside>
        </article>
      </main>
      <PublicFooter />
    </div>
  );
}
