import Link from 'next/link';

interface HeroCardData {
  name: string;
  role: string;
  bgGradient: string;
  accentLabel: string;
  avatarBg: string;
  initials: string;
  positionClass: string;
  sizeClass: string;
}

const FLOATING_CARDS: HeroCardData[] = [
  // Left cluster
  {
    name: 'LEOBEER',
    role: 'นักตัดต่อวิดีโอ AI · Bangkok',
    bgGradient: 'linear-gradient(145deg, #d8d5ce 0%, #9b958b 100%)',
    accentLabel: 'STUDIO',
    avatarBg: '#27272a',
    initials: 'LB',
    positionClass: 'left-[3%] -top-10 -rotate-6',
    sizeClass: 'w-[185px]',
  },
  {
    name: 'Chapavich Temnitikul',
    role: 'นักประพันธ์เพลง · Bangkok',
    bgGradient: 'linear-gradient(145deg, #f5e6d3 0%, #1c1917 65%)',
    accentLabel: 'VINYL',
    avatarBg: '#991b1b',
    initials: 'CT',
    positionClass: '-left-[3%] top-[135px] -rotate-3',
    sizeClass: 'w-[170px]',
  },
  {
    name: 'Slayalldeep',
    role: 'ศิลปิน · Jakarta',
    bgGradient: 'linear-gradient(145deg, #f9fafb 0%, #d1d5db 100%)',
    accentLabel: 'INK ART',
    avatarBg: '#111827',
    initials: 'SL',
    positionClass: 'left-[10%] top-[235px] rotate-6',
    sizeClass: 'w-[178px]',
  },
  {
    name: 'Bold Sarunyoo',
    role: 'นักออกแบบเว็บไซต์ · Bangkok',
    bgGradient: 'linear-gradient(145deg, #3f2e21 0%, #785a40 100%)',
    accentLabel: 'WEB UI',
    avatarBg: '#334155',
    initials: 'BS',
    positionClass: '-left-[2%] top-[380px] -rotate-3',
    sizeClass: 'w-[195px]',
  },
  {
    name: 'Weng Kitsana',
    role: 'ช่างภาพ · San Francisco',
    bgGradient: 'linear-gradient(145deg, #e58e26 0%, #b33939 100%)',
    accentLabel: 'PORTRAIT',
    avatarBg: '#78350f',
    initials: 'WK',
    positionClass: 'left-[5%] top-[495px] rotate-3',
    sizeClass: 'w-[205px]',
  },
  // Right cluster
  {
    name: 'buttercup',
    role: 'นักออกแบบแพ็กเกจจิ้ง · Bangkok',
    bgGradient: 'linear-gradient(145deg, #b58918 0%, #8a640b 100%)',
    accentLabel: 'PACKAGING',
    avatarBg: '#422006',
    initials: 'BC',
    positionClass: 'right-[6%] -top-10 rotate-6',
    sizeClass: 'w-[185px]',
  },
  {
    name: 'Peter Sato',
    role: 'นักออกแบบภายใน · Osaka',
    bgGradient: 'linear-gradient(145deg, #5c3a21 0%, #1c140e 100%)',
    accentLabel: 'INTERIOR',
    avatarBg: '#7c2d12',
    initials: 'PS',
    positionClass: '-right-[2%] top-[105px] -rotate-3',
    sizeClass: 'w-[182px]',
  },
  {
    name: 'Nguyen Van Nam',
    role: 'ช่างภาพงานแต่ง · Ho Chi Minh',
    bgGradient: 'linear-gradient(145deg, #a8998a 0%, #44382f 100%)',
    accentLabel: 'WEDDING',
    avatarBg: '#374151',
    initials: 'NN',
    positionClass: 'right-[1%] top-[270px] -rotate-6',
    sizeClass: 'w-[215px]',
  },
  {
    name: 'Pakincht',
    role: '3D & Architecture · Bangkok',
    bgGradient: 'linear-gradient(145deg, #64748b 0%, #1e293b 100%)',
    accentLabel: '3D SCENE',
    avatarBg: '#0f172a',
    initials: 'PK',
    positionClass: 'right-[7%] top-[515px] rotate-3',
    sizeClass: 'w-[175px]',
  },
  {
    name: 'MOD SUPACHA',
    role: 'นักออกแบบกราฟิก · Bangkok',
    bgGradient: 'linear-gradient(145deg, #bae6fd 0%, #38bdf8 100%)',
    accentLabel: 'GRAPHIC',
    avatarBg: '#0369a1',
    initials: 'MS',
    positionClass: '-right-[2%] top-[535px] rotate-6',
    sizeClass: 'w-[180px]',
  },
];

function HeroCard({ card, compact = false }: { card: HeroCardData; compact?: boolean }) {
  return (
    <article
      className={`overflow-hidden rounded-[18px] border border-black/[0.08] bg-white shadow-[0_14px_34px_rgba(0,0,0,0.08)] ${
        compact ? 'w-full' : `${card.sizeClass} absolute ${card.positionClass}`
      }`}
    >
      <div
        className="relative flex aspect-[4/3] items-end justify-between p-3"
        style={{ background: card.bgGradient }}
      >
        <span className="rounded-full bg-black/25 px-2 py-0.5 text-[9px] font-bold tracking-wider text-white/90 backdrop-blur-xs">
          {card.accentLabel}
        </span>
      </div>
      <div className="relative bg-white px-3 pb-3 pt-4">
        <div
          className="absolute -top-4 left-3 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white shadow-xs"
          style={{ backgroundColor: card.avatarBg }}
        >
          {card.initials}
          <span
            className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border border-white bg-[#22c55e]"
            aria-hidden="true"
          />
        </div>
        <p className="truncate text-xs font-bold text-[#111315]">{card.name}</p>
        <p className="truncate text-[10px] text-[#6b7280]">{card.role}</p>
      </div>
    </article>
  );
}

export function HeroCollage() {
  return (
    <section
      aria-labelledby="start-selling-heading"
      className="relative overflow-hidden bg-white pb-16 pt-16 sm:min-h-[760px] sm:pb-24 sm:pt-28"
    >
      {/* Floating Tilted Cards on Desktop */}
      <div className="pointer-events-none mx-auto hidden max-w-[1440px] lg:block">
        {FLOATING_CARDS.map((card) => (
          <HeroCard key={card.name} card={card} />
        ))}
      </div>

      {/* Centered Editorial Copy */}
      <div className="relative z-10 mx-auto max-w-[660px] px-5 pt-6 text-center sm:pt-16">
        <h1
          id="start-selling-heading"
          className="text-[44px] font-bold leading-[1.15] tracking-tight text-[#23272e] sm:text-[68px]"
        >
          โชว์ให้โลกได้เห็น
          <br />
          ว่า{' '}
          <em className="font-accent not-italic text-[58px] font-bold text-[#23272e] sm:text-[82px]">
            คุณ
          </em>{' '}
          เจ๋งแค่ไหน
        </h1>

        <p className="mx-auto mt-5 max-w-[440px] text-sm text-[#4b5563] sm:text-base">
          AI จะรู้ว่าคุณคือใครก็อยู่ที่ผลงานในพอร์ตโฟลิโอคุณ
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center rounded-full bg-[#111315] px-7 text-sm font-semibold text-white transition hover:bg-[#23272e] active:scale-[0.97]"
          >
            เริ่มเลย
          </Link>
          <a
            href="#profile-showcase"
            className="inline-flex h-11 items-center justify-center rounded-full border border-[#e5e7eb] bg-white px-7 text-sm font-semibold text-[#111315] transition hover:bg-[#f9fafb] active:scale-[0.97]"
          >
            ดูโปรไฟล์ดีเด่น
          </a>
        </div>

        {/* Mobile / Tablet compact grid */}
        <div className="mt-10 grid grid-cols-2 gap-3 text-left sm:grid-cols-3 lg:hidden">
          {FLOATING_CARDS.slice(0, 6).map((card) => (
            <HeroCard key={card.name} card={card} compact />
          ))}
        </div>

        <div className="mt-12 flex justify-center sm:mt-28">
          <a
            href="#people"
            className="inline-flex flex-col items-center gap-1 text-xs font-medium text-[#6b7280] transition hover:text-[#111315]"
          >
            <span>เลื่อนลง</span>
            <span aria-hidden="true" className="text-sm">⌄</span>
          </a>
        </div>
      </div>
    </section>
  );
}
