import React, { useEffect, useState } from 'react';
import { TobDeeWordmark } from './Icons';

interface TopNavProps {
  onGetStarted: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({ onGetStarted }) => {
  const [isOnDark, setIsOnDark] = useState(false);

  useEffect(() => {
    let raf = 0;

    const checkDarkBehind = () => {
      raf = 0;
      const darkSections = document.querySelectorAll('.tb-dark-section');
      let dark = false;
      darkSections.forEach((sec) => {
        const rect = sec.getBoundingClientRect();
        if (rect.top <= 48 && rect.bottom >= 48) {
          dark = true;
        }
      });
      setIsOnDark(dark);
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(checkDarkBehind);
    };

    checkDarkBehind();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <header className="tb-topnav-wrap" aria-label="เมนูหลัก TobDee">
      <div className={`tb-topnav-pill ${isOnDark ? 'is-on-dark' : ''}`}>
        <a
          href="#top"
          aria-label="ตอบดี TobDee"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="inline-flex items-center"
        >
          <TobDeeWordmark inverted={isOnDark} />
        </a>

        <button
          type="button"
          onClick={onGetStarted}
          style={{ color: '#FFFFFF' }}
          className="rounded-full bg-[#147A63] px-5 py-2 text-sm font-semibold shadow-sm transition hover:bg-[#106551]"
        >
          เริ่มเลย
        </button>
      </div>
    </header>
  );
};
