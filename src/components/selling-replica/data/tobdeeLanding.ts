export interface TobDeeOrbitCard {
  id: string;
  side: 'left' | 'right';
  category: string;
  title: string;
  reward: string;
  duration: string;
  tag: string;
  rotate: number;
  offsetClass: string;
}

export const TOBDEE_ORBIT_CARDS: TobDeeOrbitCard[] = [
  {
    id: 'fin-app',
    side: 'left',
    category: 'การเงิน & แอป',
    title: 'พฤติกรรมการใช้แอปการเงินในชีวิตประจำวัน',
    reward: '฿25.00',
    duration: '8–10 นาที',
    tag: 'เปิดรับ 120 คน',
    rotate: -3,
    offsetClass: 'xl:translate-x-4',
  },
  {
    id: 'ai-trend',
    side: 'left',
    category: 'เทคโนโลยี & AI',
    title: 'แนวโน้มการใช้ AI ในการทำงานและการเรียน',
    reward: '฿20.00',
    duration: '7–9 นาที',
    tag: 'ผ่านตรวจ AI แล้ว',
    rotate: 2.5,
    offsetClass: 'xl:-translate-x-2',
  },
  {
    id: 'cafe-sme',
    side: 'left',
    category: 'วิจัยธุรกิจ SME',
    title: 'สำรวจความต้องการลูกค้าคาเฟ่และเครื่องดื่ม',
    reward: '฿20.00',
    duration: '6–8 นาที',
    tag: 'เปิดรับ 80 คน',
    rotate: -2,
    offsetClass: 'xl:translate-x-6',
  },
  {
    id: 'stream',
    side: 'right',
    category: 'สื่อดิจิทัล',
    title: 'ความพึงพอใจต่อบริการ Streaming Platform',
    reward: '฿30.00',
    duration: '10–12 นาที',
    tag: 'แนะนำสำหรับคุณ',
    rotate: 3,
    offsetClass: 'xl:-translate-x-4',
  },
  {
    id: 'shop-online',
    side: 'right',
    category: 'E-commerce',
    title: 'พฤติกรรมการเลือกซื้อสินค้าออนไลน์ Gen Z',
    reward: '฿35.00',
    duration: '12 นาที',
    tag: 'โควตาว่าง',
    rotate: -2.5,
    offsetClass: 'xl:translate-x-2',
  },
  {
    id: 'wallet-proof',
    side: 'right',
    category: 'Reward System',
    title: 'ยอดสะสมโปร่งใส คำนวณด้วย Ledger จริง',
    reward: '528 ฿',
    duration: 'ตรวจสอบได้ทุกบาท',
    tag: 'PDPA Safe',
    rotate: 2,
    offsetClass: 'xl:-translate-x-6',
  },
];

export const TOBDEE_HERO_COPY = {
  headingLine1: 'ตอบแบบสอบถามคุณภาพ',
  headingLine2Prefix: 'เปลี่ยนเวลาเป็น',
  accentWords: ['รายได้จริง', 'คุณค่า', 'Reward'],
  subtitle:
    'ทุกคำตอบมีมูลค่า ทุกงานวิจัยมีมาตรฐาน — โปร่งใส ปลอดภัย ไม่ขายข้อมูลส่วนตัว',
  ctaPrimary: 'เริ่มเลย',
  ctaSecondary: 'ดูตัวอย่างระบบ',
  scrollCue: 'เลื่อนลงดูเพิ่มเติม',
};

export const TOBDEE_SHOWCASE = {
  heading: 'ออกแบบมาเพื่อความโปร่งใสทั้งผู้ตอบและผู้วิจัย',
  subtitle: 'เลือกดูมุมมองที่ตรงกับคุณได้ทันทีในบัญชีเดียว',
  tabs: [
    {
      id: 'respondent' as const,
      label: 'สำหรับผู้ตอบแบบสอบถาม',
      headline: 'เลือกตอบเฉพาะงานที่ตรงโปรไฟล์ และเช็กยอด Reward ได้ชัดเจน',
      bullets: [
        'แสดงค่าตอบแทน (฿) และเวลาที่ใช้ชัดเจนก่อนเริ่มทำ',
        'ผู้วิจัยเห็นเฉพาะนามแฝง ไม่เห็นชื่อจริง อีเมล หรือเบอร์โทร',
        'บันทึกยอดทุกบาทผ่าน Double-Entry Ledger ตรวจสอบได้จริง',
      ],
    },
    {
      id: 'researcher' as const,
      label: 'สำหรับนักวิจัย & ธุรกิจ SME',
      headline: 'ได้กลุ่มตัวอย่างที่คัดกรองแล้ว พร้อมระบบตรวจจริยธรรมอัจฉริยะ',
      bullets: [
        'AI Ethics Screening ช่วยเช็กคำถามชี้นำก่อนส่งตรวจอนุมัติ',
        'จับคู่กลุ่มเป้าหมายแม่นยำและกันการตอบซ้ำอัตโนมัติ',
        'ติดตามยอดตอบและส่งออกข้อมูลแบบ Pseudonymous ID ปลอดภัย',
      ],
    },
  ],
};

export const TOBDEE_PAIN = {
  heading: 'ทำไมแบบสอบถามแบบเดิมถึงไม่น่าเชื่อถือ..',
  body: 'ไม่ว่าคุณจะเป็นผู้ตอบที่อยากได้ผลตอบแทนที่เป็นธรรม หรือนักวิจัยที่ต้องการข้อมูลจริง ปัญหาเหล่านี้ทำให้เสียเวลาทั้งสองฝ่าย',
  notes: [
    {
      id: 'note-1',
      text: 'ทำแบบสอบถามฟรีๆ ตั้ง 15 นาที สุดท้ายไม่ได้อะไรเลย',
      bg: '#b3efbd',
      rotate: -2.5,
      tag: 'ผู้ตอบแบบสอบถาม',
    },
    {
      id: 'note-2',
      text: 'กลัวกรอกข้อมูลส่วนตัวแล้วโดนเอาเบอร์ไปขายต่อ',
      bg: '#d3bdff',
      rotate: 2,
      tag: 'ความปลอดภัย & PDPA',
    },
    {
      id: 'note-3',
      text: 'แจกแบบสอบถามในกลุ่มเพื่อน ได้แต่คนกดมั่วเอาใจ',
      bg: '#ffafa3',
      rotate: -1.5,
      tag: 'นักวิจัย & นักศึกษา',
    },
    {
      id: 'note-4',
      text: 'ไม่แน่ใจว่าคำถามของเราเข้าข่ายละเมิดจริยธรรมไหม',
      bg: '#b3f4ef',
      rotate: 2.5,
      tag: 'จริยธรรมการวิจัย',
    },
    {
      id: 'note-5',
      text: 'ตั้งงบเก็บข้อมูลทีไร เจอบอทปั่นคำตอบจนข้อมูลพัง',
      bg: '#ffe299',
      rotate: -2,
      tag: 'คุณภาพกลุ่มตัวอย่าง',
    },
  ],
};

export const TOBDEE_COMPARISON = {
  headingLead: 'ต่างจากการสุ่มส่งลิงก์แบบเดิม',
  headingAccent: 'อย่างชัดเจน',
  traditional: {
    badge: 'แบบเดิม / สุ่มแจกลิงก์',
    title: 'เสี่ยงเจอบอท & ข้อมูลรั่ว',
    points: [
      'ผู้ตอบไม่มั่นใจว่าจะได้รับค่าตอบแทนจริงหรือไม่',
      'ไม่มีการคัดกรองอายุ 18+ หรือกันตอบซ้ำอย่างเป็นระบบ',
      'เสี่ยงต่อคำถามชี้นำหรือข้อมูลอ่อนไหวที่ผิดหลักจริยธรรม',
    ],
  },
  tobdee: {
    badge: 'ตอบดี TobDee',
    title: 'ทุกคำตอบมีมูลค่า ทุกงานวิจัยมีมาตรฐาน',
    points: [
      'ระบุค่าตอบแทนและระยะเวลาล่วงหน้า คำนวณผ่าน Ledger จริง',
      'แยก Identity Vault ออกจากคำตอบ ปกป้องตัวตนผู้ตอบ 100%',
      'มี AI Ethics Screening และ Admin Review Gate ก่อนเผยแพร่',
    ],
  },
};

export const TOBDEE_PILLARS = {
  heading: 'ครบทุกมาตรฐานในแพลตฟอร์มเดียว',
  subtitle: 'AI-Powered Ethical Research Marketplace สำหรับคนไทย',
  items: [
    {
      title: 'Smart Target Matching',
      desc: 'จับคู่แบบสอบถามให้ตรงกับโปรไฟล์และความสนใจจริง ไม่เสียเวลาคัดกรองซ้ำ',
    },
    {
      title: 'AI Ethics Screening',
      desc: 'AI ช่วยตรวจสอบคำถามชี้นำและประเด็นจริยธรรมเบื้องต้นก่อนเปิดรับคำตอบ',
    },
    {
      title: 'Verified Respondents',
      desc: 'รองรับเกณฑ์อายุ 18+ และระบบยืนยันตัวตน (e-KYC) เพื่อลดสแปมและบอท',
    },
    {
      title: 'Secure & Transparent',
      desc: 'ปกป้องข้อมูลส่วนบุคคลด้วยหลัก PDPA 3-Tier Erasure และ Row Level Security',
    },
    {
      title: 'Reward System',
      desc: 'บันทึกและคำนวณค่าตอบแทนด้วย Double-Entry Ledger ตรวจสอบย้อนหลังได้',
    },
    {
      title: 'Research Insights',
      desc: 'ติดตามความคืบหน้าของงานวิจัยและส่งออกข้อมูลแบบไม่ระบุตัวตน (Pseudonymous)',
    },
  ],
};
