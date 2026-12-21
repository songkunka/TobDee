import { respondentSteps } from '../data/tobdeeLanding';

function StepArt({ kind }: { kind: 'account' | 'profile' | 'reward' }) {
  if (kind === 'account') {
    return (
      <svg aria-hidden="true" width="120" height="92" viewBox="0 0 120 92" fill="none" className="tb-step-art">
        <circle cx="60" cy="48" r="38" fill="#e6f5ef" />
        <rect x="24" y="21" width="70" height="52" rx="12" fill="#ffffff" stroke="var(--td-line)" strokeWidth="1.5" />
        <circle cx="44" cy="44" r="11" fill="var(--td-emerald)" />
        <circle cx="44" cy="41.5" r="3.6" fill="#ffffff" />
        <path d="M38.2 50.2c1.2-2.6 3.1-3.7 5.8-3.7s4.6 1.1 5.8 3.7" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        <rect x="61" y="37" width="23" height="5.5" rx="2.75" fill="var(--td-ink)" />
        <rect x="61" y="47" width="16" height="4.5" rx="2.25" fill="#a8c7bb" />
        <rect x="34" y="61" width="38" height="4.5" rx="2.25" fill="#dcebe4" />
        <circle cx="91" cy="67" r="12" fill="#20a477" stroke="#ffffff" strokeWidth="2.5" />
        <path d="M86.2 67.2l3.1 3.1 6.2-6.4" stroke="#ffffff" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M100 18l1.6-4.2 1.6 4.2 4.2 1.6-4.2 1.6-1.6 4.2-1.6-4.2-4.2-1.6z" fill="#20a477" />
      </svg>
    );
  }

  if (kind === 'profile') {
    return (
      <svg aria-hidden="true" width="120" height="92" viewBox="0 0 120 92" fill="none" className="tb-step-art">
        <circle cx="60" cy="48" r="38" fill="#e6f5ef" />
        <rect x="24" y="18" width="66" height="58" rx="12" fill="#ffffff" stroke="var(--td-line)" strokeWidth="1.5" />
        <rect x="35" y="29" width="32" height="5.5" rx="2.75" fill="var(--td-ink)" />
        <circle cx="40" cy="45" r="6" fill="#20a477" />
        <path d="M37.4 45.1l1.8 1.8 3.5-3.6" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="51" y="42.5" width="28" height="5" rx="2.5" fill="var(--td-emerald)" />
        <circle cx="40" cy="61" r="5.5" fill="#ffffff" stroke="#b6d3c6" strokeWidth="1.8" />
        <rect x="51" y="58.5" width="22" height="5" rx="2.5" fill="#c7ddd4" />
        <rect x="66" y="13" width="38" height="20" rx="10" fill="var(--td-emerald)" stroke="#ffffff" strokeWidth="2" />
        <circle cx="77" cy="23" r="3.2" fill="var(--td-mint)" />
        <rect x="83" y="20.75" width="14" height="4.5" rx="2.25" fill="#ffffff" />
        <circle cx="19" cy="64" r="3.5" fill="var(--td-mint)" />
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" width="120" height="92" viewBox="0 0 120 92" fill="none" className="tb-step-art">
      <defs>
        <linearGradient id="tbGoldFace" x1="36" y1="18" x2="88" y2="74" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffe58a" />
          <stop offset="48%" stopColor="var(--td-gold)" />
          <stop offset="100%" stopColor="#d89216" />
        </linearGradient>
        <linearGradient id="tbGoldBack" x1="22" y1="34" x2="62" y2="78" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbd56a" />
          <stop offset="100%" stopColor="#cc8612" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="48" r="38" fill="#fef4d8" />
      <circle cx="60" cy="48" r="32" stroke="#f5dc93" strokeWidth="1.5" strokeDasharray="4 5" />
      {/* Secondary stacked gold coin */}
      <circle cx="41" cy="56" r="19" fill="#c78110" />
      <circle cx="41" cy="54" r="18" fill="url(#tbGoldBack)" stroke="#ffe599" strokeWidth="1.5" />
      {/* Main hero gold Baht coin */}
      <circle cx="64" cy="48" r="27" fill="#c9820e" />
      <circle cx="64" cy="45.5" r="26" fill="url(#tbGoldFace)" stroke="#fff0b8" strokeWidth="1.8" />
      <circle cx="64" cy="45.5" r="20.5" stroke="#fff3c4" strokeOpacity="0.85" strokeWidth="1.6" />
      {/* Subtle diagonal coin sheen */}
      <path d="M47 32L57 22L63 24L49 38Z" fill="#ffffff" fillOpacity="0.35" />
      {/* Crisp Baht symbol */}
      <path
        d="M64 31v29M58.5 35.5h6.8c3.2 0 5.4 1.6 5.4 4.3 0 2.3-1.5 3.7-3.6 4.2 2.7.5 4.6 2.1 4.6 4.8 0 3.2-2.6 5.2-6.2 5.2h-7V35.5z"
        stroke="#8d5404"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M58.5 44.3h7.3" stroke="#8d5404" strokeWidth="2.6" strokeLinecap="round" />
      {/* Verified emerald badge tying reward to TobDee green */}
      <circle cx="88" cy="64" r="11.5" fill="var(--td-emerald)" stroke="#ffffff" strokeWidth="2.5" />
      <path d="M83.5 64.2l2.9 2.9 5.8-6" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      {/* Gold sparkles */}
      <path d="M96 19l1.8-4.8 1.8 4.8 4.8 1.8-4.8 1.8-1.8 4.8-1.8-4.8-4.8-1.8z" fill="#e8a520" />
      <path d="M22 28l1.2-3.2 1.2 3.2 3.2 1.2-3.2 1.2-1.2 3.2-1.2-3.2-3.2-1.2z" fill="#f0b630" />
    </svg>
  );
}

export function ProfileShowcase() {
  return (
    <section className="tb-container tb-steps" id="showcase" aria-labelledby="steps-title">
      <div className="tb-steps-head">
        <h2 id="steps-title">เริ่มต้นตอบแบบสอบถามใน 3 ขั้นตอน</h2>
        <p className="tb-steps-sub">
          ขั้นตอนโปร่งใส ชัดเจน ตั้งแต่สมัครสมาชิกจนถึงการรับค่าตอบแทนเข้ากระเป๋าเงิน
        </p>
      </div>
      <ol className="tb-steps-grid">
        {respondentSteps.map(({ key, title, body, highlight }, index) => (
          <li key={title} className={highlight ? 'tb-step-card tb-step-reward' : 'tb-step-card'}>
            <div className="tb-step-visual">
              <span className="tb-step-num" aria-hidden="true">{index + 1}</span>
              <StepArt kind={key} />
            </div>
            <h3>{title}</h3>
            <p>{body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
