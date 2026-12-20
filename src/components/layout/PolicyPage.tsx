import Link from 'next/link';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';
import { noticeVersion } from '@/lib/legal';
import { PublicFooter } from './PublicFooter';
import { PublicNav } from './PublicNav';

type Props = { title: string; summary: string; sections: [string, ...string[]][] };

export async function PolicyPage({ title, summary, sections }: Props) {
  const ctx = await getAuthenticatedContext();
  const home = ctx ? await resolvePostAuthRoute(ctx.userId, undefined, ctx.roles) : '/';
  return (
    <div className="min-h-screen bg-[#f5f9f7] text-[#1d2b26]">
      <a href="#policy" className="sr-only focus:not-sr-only">ข้ามไปเนื้อหา</a>
      <PublicNav mode="auth" logoHref={home} secondaryHref={home}
        secondaryLabel={ctx ? 'กลับเข้าสู่แอป' : 'กลับหน้าแรก'} />
      <main id="policy" tabIndex={-1} className="mx-auto max-w-[840px] px-4 py-8 sm:py-12">
        <article className="rounded-3xl border border-[#d4e3dc] bg-white p-5 leading-8 sm:p-10">
          <header className="space-y-3">
            <p className="text-sm font-semibold text-[#106551]">ตอบดี · ฉบับทดลอง {noticeVersion} · 21 ธันวาคม 2569</p>
            <h1 className="text-2xl font-bold leading-snug sm:text-3xl">{title}</h1>
            <p>{summary}</p>
          </header>
          <nav aria-label="ในหน้านี้" className="my-6 rounded-2xl bg-[#e6efeb] p-4 text-[#105846]">
            <ol className="list-decimal pl-6">
              {sections.map(([heading], index) => (
                <li key={heading}><a className="underline underline-offset-4" href={'#section-' + index}>{heading}</a></li>
              ))}
            </ol>
          </nav>
          {sections.map(([heading, ...paragraphs], index) => (
            <section key={heading} id={'section-' + index} tabIndex={-1} className="mt-7 scroll-mt-6 space-y-2">
              <h2 className="text-xl font-bold">{heading}</h2>
              {paragraphs.map(text => <p className="text-[#394f46]" key={text}>{text}</p>)}
            </section>
          ))}
          <aside className="mt-8 space-y-2 border-t border-[#d4e3dc] pt-5 text-sm leading-7">
            <h2 className="text-lg font-semibold">ข้อมูลบริการและช่องทางในบัญชี</h2>
            <p>ตอบดี (TobDee) · แพลตฟอร์มแบบสอบถามออนไลน์ช่วงทดลอง · tobdee.netlify.app</p>
            <p>ยังไม่มีการเผยแพร่ชื่อผู้ประกอบการตามกฎหมาย ที่อยู่ หรืออีเมลติดต่อที่ยืนยันแล้ว ช่องทางด้านล่างใช้สำหรับบัญชีของคุณเท่านั้น</p>
            <div className="flex flex-wrap gap-x-5 font-semibold text-[#106551] underline underline-offset-4">
              <Link href="/profile">ดูข้อมูลโปรไฟล์</Link>
              <Link href="/privacy-settings">จัดการคำขอลบข้อมูล</Link>
              <Link href={ctx ? home : '/login'}>{ctx ? 'กลับเข้าสู่แอป' : 'เข้าสู่ระบบ'}</Link>
            </div>
          </aside>
        </article>
      </main>
      <PublicFooter />
    </div>
  );
}
