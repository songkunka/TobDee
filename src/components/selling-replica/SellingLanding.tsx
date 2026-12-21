import { PolicyLinks } from '@/components/layout/PolicyLinks';
import { AppBand } from './components/AppBand';
import { HeroSection } from './components/HeroSection';
import { ArrowUpIcon, TobDeeWordmark } from './components/Icons';
import { ProfileShowcase } from './components/ProfileShowcase';
import { TopNav } from './components/TopNav';
import { questions } from './data/tobdeeLanding';
import './styles/tobdee-landing.css';

export function SellingLanding() {
  return (
    <div id="top" className="tb-landing-root">
      <a className="tb-skip" href="#main">ข้ามไปเนื้อหาหลัก</a>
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
        <div className="tb-container tb-footer-bar">
          <div className="tb-footer-meta">
            <a href="#top" className="tb-brand" aria-label="ตอบดี (TobDee) กลับไปด้านบน">
              <TobDeeWordmark />
            </a>
            <span className="tb-footer-copy">© 2026 TobDee</span>
          </div>
          <div className="tb-footer-end">
            <PolicyLinks />
            <a href="#top" className="tb-top-btn" aria-label="กลับไปด้านบนของหน้า">
              <ArrowUpIcon size={15} />
              <span>กลับด้านบน</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
