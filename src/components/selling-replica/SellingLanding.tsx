import Link from 'next/link';
import { EnvStatusBanner } from '@/components/brand/EnvStatusBanner';
import { AppBand } from './components/AppBand';
import { HeroSection } from './components/HeroSection';
import { ProfileShowcase } from './components/ProfileShowcase';
import { TopNav } from './components/TopNav';
import { questions } from './data/tobdeeLanding';
import './styles/tobdee-landing.css';

export function SellingLanding() {
  return (
    <div id="top" className="tb-landing-root">
      <a className="tb-skip" href="#main">ข้ามไปเนื้อหาหลัก</a>
      <EnvStatusBanner />
      <TopNav />
      <main id="main" tabIndex={-1}>
        <HeroSection />
        <ProfileShowcase />
        <AppBand />
        <section className="tb-container tb-faq" id="faq" aria-labelledby="faq-title">
          <h2 id="faq-title">คำถามที่พบบ่อย</h2>
          <div>
            {questions.map(({ title, answer }, index) => (
              <details key={title} open={index === 0}>
                <summary>{title}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <footer className="tb-footer">
        <div className="tb-container flex flex-wrap items-center justify-between gap-x-6">
          <a href="#top" className="font-bold">ตอบดี (TobDee) ↑</a>
          <div className="flex flex-wrap gap-x-6">
            <Link href="/terms">ข้อกำหนดการใช้บริการ</Link>
            <Link href="/privacy">ประกาศความเป็นส่วนตัว</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
