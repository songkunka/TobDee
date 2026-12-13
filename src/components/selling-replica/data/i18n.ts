export type LocaleCode = 'th' | 'en' | 'id';

export interface SellingCopy {
  common: {
    getStarted: string;
    secondaryCta: string;
    close: string;
    earned: string;
    orders: string;
    rehires: string;
    reviews: string;
    rating: string;
    post: string;
    services: string;
    about: string;
  };
  appBar: {
    message: string;
    getApp: string;
  };
  app: {
    get: string;
    scan: string;
    dismissHint: string;
    dialogLabel: string;
    qrLabel: string;
    badges: {
      'app-store': string;
      'google-play': string;
    };
    bandTitle: {
      muted: string;
      lead: string;
      accent: string;
    };
    facts: { label: string; value: string }[];
  };
  header: {
    primary: string;
    home: string;
    future: string;
    operated: string;
    copyright: string;
    privacy: string;
  };
  hero: {
    cards: string;
    headingLead: string;
    headingWhat: string;
    headingCanDo: string;
    subtitle: string;
    scrollDown: string;
    professions: Record<string, string>;
  };
  people: {
    titleLead: string;
    titleWord: string;
    bodyLead: string;
    bodyRest: string;
    communityText: string;
    country: string;
    message: string;
  };
  feed: {
    tabs: {
      posts: string;
      services: string;
      reviews: string;
      about: string;
    };
    viewAll: string;
    sold: (count: number) => string;
    readMinutes: (mins: number) => string;
    ofFive: string;
    verdict: {
      excellent: string;
      veryGood: string;
      good: string;
    };
    dimensions: {
      responseSpeed: string;
      serviceQuality: string;
      skill: string;
      value: string;
    };
    summaryTitle: (name: string) => string;
    summarySubtitle: string;
    asSeller: string;
    allReviews: string;
    showMore: string;
    showLess: string;
    work: string;
    education: string;
    skills: string;
    present: string;
    certificates: string;
    languages: string;
    awards: string;
    issued: (date: string) => string;
    issuer: (issuer: string) => string;
  };
  profile: {
    showcase: string;
    occupations: string;
    profileOf: (name: string) => string;
    claim: string;
    followersCount: (count: string) => string;
  };
  pain: {
    heading: string;
    body: string;
    notes: string[];
  };
  commission: {
    titleBase: string;
    titleAccent: string;
    foundDesktop: string;
    foundCompact: string;
    referralOnly: string;
    referralBody: string;
    yourClient: string;
    yourClientQuestion: string;
    forever: string;
    directBody: string;
    why: string;
    message: string;
    referralFee: string;
    earnedFrom: string;
  };
  why: {
    closeDialog: string;
    title: string;
    intro: string;
    benefits: [string, string][];
    footer: string;
  };
  platform: {
    heading: string;
    documentLead: string;
    documentRest: string;
    discovered: string;
    earn: string;
    more: string;
    secure: string;
    paymentWorldwide: string;
    keepOrders: string;
    organized: string;
    paymentProtection: string;
    dailyWithdrawal: string;
  };
  agents: {
    title: string;
    from: string;
    topics: [string, [string, string], [string, string]][];
  };
  invoice: {
    metas: string[];
    held: string;
    paid: string;
    unpaid: string;
    new: string;
    inProgress: string;
    delivered: string;
    quotation: string;
    validUntil: string;
    service: string;
  };
  profileVisual: {
    followers: string;
    bio: string;
    location: string;
    quotes: string[];
  };
  onboardingModal: {
    title: string;
    subtitle: string;
    handlePlaceholder: string;
    cta: string;
    orDownload: string;
    successTitle: string;
    successBody: (handle: string) => string;
  };
}

export const COPY: Record<LocaleCode, SellingCopy> = {
  th: {
    common: {
      getStarted: 'เริ่มเลย',
      secondaryCta: 'ดูโปรไฟล์ดีเด่น',
      close: 'ปิด',
      earned: 'รายได้',
      orders: 'ออเดอร์',
      rehires: 'จ้างซ้ำ',
      reviews: 'รีวิว',
      rating: 'คะแนน',
      post: 'ผลงาน',
      services: 'บริการ',
      about: 'เกี่ยวกับ',
    },
    appBar: {
      message: 'แอป fastwork.com มาแล้ว',
      getApp: 'ดาวน์โหลดแอป',
    },
    app: {
      get: 'ดาวน์โหลดแอป',
      scan: 'สแกนเพื่อดาวน์โหลด',
      dismissHint: 'คลิกพื้นหลังเพื่อปิด',
      dialogLabel: 'ดาวน์โหลดแอป fastwork.com',
      qrLabel: 'QR Code สำหรับดาวน์โหลดแอป fastwork.com',
      badges: {
        'app-store': 'ดาวน์โหลดได้ที่ App Store',
        'google-play': 'ดาวน์โหลดได้จาก Google Play',
      },
      bandTitle: {
        muted: 'เงินอยู่ในอากาศ',
        lead: 'โอกาสอยู่ใน',
        accent: 'fastwork.com',
      },
      facts: [
        { label: 'ราคา', value: 'ฟรี' },
        { label: 'ใช้ได้บน', value: 'iOS & Android' },
        { label: 'หมวดหมู่', value: 'ธุรกิจ' },
      ],
    },
    header: {
      primary: 'เมนูหลัก',
      home: 'fastwork',
      future: 'อนาคตของการทำงานกำลังจะมาถึง อย่าให้โลกมองข้ามตัวตนของคุณ',
      operated: 'ดำเนินการโดย Changesea Pte. Ltd. · สิงคโปร์',
      copyright: '© 2026 fastwork สงวนลิขสิทธิ์',
      privacy: 'นโยบายความเป็นส่วนตัว',
    },
    hero: {
      cards: 'การ์ดผลงานเด่น',
      headingLead: 'โชว์ให้โลกได้เห็น',
      headingWhat: 'ว่า',
      headingCanDo: 'เจ๋งแค่ไหน',
      subtitle: 'AI จะรู้ว่าคุณคือใครก็อยู่ที่ผลงานในพอร์ตโฟลิโอคุณ',
      scrollDown: 'เลื่อนลง',
      professions: {
        'sound-composer': 'นักประพันธ์เพลง',
        'packaging-designer': 'นักออกแบบแพ็กเกจจิ้ง',
        'ai-video-editor': 'นักตัดต่อวิดีโอ AI',
        artist: 'ศิลปิน',
        'web-designer': 'นักออกแบบเว็บไซต์',
        photographer: 'ช่างภาพ',
        'interior-designer': 'นักออกแบบภายใน',
        'graphic-designer': 'นักออกแบบกราฟิก',
        'wedding-photographer': 'ช่างภาพงานแต่ง',
      },
    },
    people: {
      titleLead: 'สุดท้ายแล้ว คนก็ยังต้องการ',
      titleWord: 'คน',
      bodyLead: 'ลูกค้าไม่ได้ซื้อแค่ผลงาน แต่ซื้อความเชี่ยวชาญ ประสบการณ์ รสนิยม และความไว้วางใจ',
      bodyRest: 'เพราะแบบนี้ พอร์ตโฟลิโอของคุณจึงสำคัญกว่าที่เคย',
      communityText: '3,788 คนกำลังโชว์ผลงานของตัวเอง',
      country: 'ประเทศไทย',
      message: 'ส่งข้อความ',
    },
    feed: {
      tabs: {
        posts: 'ผลงาน',
        services: 'บริการ',
        reviews: 'รีวิว',
        about: 'เกี่ยวกับ',
      },
      viewAll: 'ดูทั้งหมด',
      sold: (c) => `ขายแล้ว ${c}`,
      readMinutes: (m) => `อ่าน ${m} นาที`,
      ofFive: '/5',
      verdict: {
        excellent: 'ยอดเยี่ยม',
        veryGood: 'ดีมาก',
        good: 'ดี',
      },
      dimensions: {
        responseSpeed: 'ความเร็วในการตอบ',
        serviceQuality: 'คุณภาพบริการ',
        skill: 'ทักษะความเชี่ยวชาญ',
        value: 'ความคุ้มค่า',
      },
      summaryTitle: (name) => `สรุปจากรีวิวของ ${name}`,
      summarySubtitle: 'สรุปจากรีวิวลูกค้าจริงบน fastwork',
      asSeller: 'ในฐานะผู้ขาย',
      allReviews: 'รีวิวทั้งหมด',
      showMore: 'ดูเพิ่มเติม',
      showLess: 'ย่อ',
      work: 'ประสบการณ์ทำงาน',
      education: 'การศึกษา',
      skills: 'ทักษะ',
      present: 'ปัจจุบัน',
      certificates: 'ใบรับรอง',
      languages: 'ภาษา',
      awards: 'ใบอนุญาตและรางวัล',
      issued: (d) => `ออกให้ ${d}`,
      issuer: (i) => `เกี่ยวข้องกับ ${i}`,
    },
    profile: {
      showcase: 'ตัวอย่างโปรไฟล์ fastwork',
      occupations: 'อาชีพ',
      profileOf: (name) => `โปรไฟล์ ${name}`,
      claim: 'จองชื่อ',
      followersCount: (c) => `ผู้ติดตาม ${c} คน`,
    },
    pain: {
      heading: 'เป็นฟรีแลนซ์นี่มันโคตรยาก..',
      body: 'ปัญหาอื่น เดี๋ยวเราจัดการให้',
      notes: [
        'ต้องใช้แชท 3 แอปคุยกับลูกค้าแต่ละคน',
        'ลูกค้ายังไม่จ่ายเงินเลย...',
        'เอกสารงานควรเก็บไว้ที่ไหนดี?',
        'จะทำเว็บพอร์ตโฟลิโอยังไงดี?',
        'ยังไม่มีรีวิวเลย จะสร้างความน่าเชื่อถือยังไงดี...',
        'ลูกค้าจะจ่ายเงินให้เรายังไง?',
        'เกลียดค่าคอมของแพลตฟอร์มจัง...',
        'จะหางานต่อไปจากไหนดี?',
        'ต้องทำใบเสนอราคาอีกแล้ว...',
        'ฤดูภาษีกำลังมา…',
        'โดนหักค่าคอมแล้วจะเหลืออะไร?',
        'ต้องร่างใบเสนอราคาอีกแล้ว...',
      ],
    },
    commission: {
      titleBase: 'ที่อื่นหักค่าคอมทุกงาน',
      titleAccent: 'แต่กับเรา คุณได้มากกว่า',
      foundDesktop: 'ถ้าลูกค้ามาจากเรา?',
      foundCompact: 'ถ้าลูกค้ามาจากเรา?',
      referralOnly: 'ค่าแนะนำเล็กน้อย จากนั้นรับเต็ม 100%',
      referralBody:
        'ถ้าเราเป็นคนพาลูกค้ามาให้ เราจะคิดค่าคอมแนะนำ 18% จากยอดที่ลูกค้าจ่าย พอถึงเพดาน $100 แล้ว คุณรับเต็ม 100% ทุกครั้ง ไม่รวมค่าธรรมเนียมการชำระเงิน',
      yourClient: 'ลูกค้าของคุณ',
      yourClientQuestion: 'พาลูกค้าเข้ามาเอง',
      forever: 'รับเต็ม 100%!',
      directBody:
        'ชวนลูกค้าผ่านลิงก์โปรไฟล์ของคุณ แล้วใช้เราเป็นแพลตฟอร์มรับงาน ไม่ต้องเสียค่าคอมแนะนำ 0% ตลอดชีวิต ไม่รวมค่าธรรมเนียมการชำระเงิน',
      why: 'ทำไมต้องพาลูกค้ามาที่ fastwork?',
      message: 'สวัสดีครับ! ผมเจอคุณบน fastwork',
      referralFee: 'ค่าแนะนำ',
      earnedFrom: 'รายได้จาก',
    },
    why: {
      closeDialog: 'ปิดหน้าต่าง',
      title: 'ทำไมต้องชวนลูกค้ามาที่ fastwork?',
      intro: 'เคล็ดลับ ที่จะทำให้โปรไฟล์โดดเด่นกว่าใคร',
      benefits: [
        [
          'ทำให้คุณน่าเชื่อถือ!',
          'เปลี่ยนทุกงานให้เป็นรีวิว ให้ลูกค้าคนอื่นช่วยบอกว่าคุณเจ๋งแค่ไหน',
        ],
        [
          'คุ้มครองการชำระเงินของคุณ',
          'ทำงานได้อย่างสบายใจ เพราะเงินถูกเก็บไว้อย่างปลอดภัยก่อนเริ่มงาน',
        ],
        [
          'จัดการทุกอย่างในที่เดียว',
          'จัดการทั้งแชท งาน เอกสาร การชำระเงิน ไปจนถึงภาษี ได้ในที่เดียว โดยไม่ต้องสลับไปมาหลายแอป',
        ],
      ],
      footer: 'แล้วจะไปทำงานที่อื่นทำไม?',
    },
    platform: {
      heading: 'อะไรที่คุณคิดว่าดี เรามีหมด',
      documentLead: 'เรียบเรียงผลงาน',
      documentRest: 'รวบรวมรีวิว',
      discovered: 'ให้ลูกค้าเจอคุณได้ง่าย',
      earn: 'เพิ่มโอกาส',
      more: 'รับงาน',
      secure: 'อยู่ที่ไหนบนโลกก็รับเงิน',
      paymentWorldwide: 'ได้อย่างปลอดภัย',
      keepOrders: 'จัดการทุกออเดอร์',
      organized: 'ให้เป็นระบบ',
      paymentProtection: 'การคุ้มครองการชำระเงิน',
      dailyWithdrawal: 'ถอนเงินได้ทุกวัน',
    },
    agents: {
      title: 'ให้เราช่วยอะไรดี?',
      from: 'เริ่มต้น',
      topics: [
        [
          'ต้องการทนายตรวจสัญญา',
          ['ตรวจสัญญา', 'ตรวจข้อตกลงภายในสัปดาห์ พร้อมแก้ไขและคำแนะนำที่ชัดเจน'],
          ['ปรึกษากฎหมาย', 'คุยเรื่องสัญญา ความเสี่ยง และโครงสร้างธุรกิจแบบลงมือทำจริง'],
        ],
        [
          'โฆษณายังไม่มีคนคลิก',
          ['สปรินต์โฆษณา', 'ปรับครีเอทีฟ การกำหนดกลุ่มเป้าหมาย และแลนดิ้งเพจให้งบกลายเป็นลูกค้า'],
          ['ชุดครีเอทีฟโฆษณา', 'โฆษณาฟีดและสตอรี่ พร้อมฮุกและหลายเวอร์ชันสำหรับทดสอบ'],
        ],
        [
          'เว็บไซต์ดูเก่าแล้ว',
          ['ปรับหน้าหลัก', 'ปรับเฮโร่ ข้อเสนอ และหลักฐานให้ผู้เข้าชมเข้าใจได้ทันที'],
          ['สร้างแลนดิ้งเพจ', 'หน้าแคมเปญเดียวที่โฟกัส เร็ว รองรับมือถือ และแก้ไขง่าย'],
        ],
        [
          'ไม่รู้จะโพสต์อะไร',
          ['แผนคอนเทนต์ 30 วัน', 'ฮุก แคปชัน และปฏิทินที่ทำให้การโพสต์ง่ายขึ้น'],
          ['วันถ่ายคอนเทนต์', 'ถ่ายภาพและคลิปตรงแบรนด์เป็นชุด ใช้โพสต์ได้หลายสัปดาห์'],
        ],
      ],
    },
    invoice: {
      metas: [
        'ออกแบบและสร้างแลนดิ้งเพจ · 20 ก.ค. 2026',
        'ออกแบบโลโก้และอัตลักษณ์แบรนด์ · 21 ก.ค. 2026',
        'ชุดออกแบบโซเชียลมีเดีย · 18 ก.ค. 2026',
        'ออกแบบโลโก้และอัตลักษณ์แบรนด์ · 12 ก.ค. 2026',
      ],
      held: 'พักไว้',
      paid: 'จ่ายแล้ว',
      unpaid: 'ยังไม่จ่าย',
      new: 'ใหม่',
      inProgress: 'กำลังดำเนินการ',
      delivered: 'ส่งงานแล้ว',
      quotation: 'ใบเสนอราคา',
      validUntil: 'ใช้ได้ถึง: 21 ส.ค. 2026',
      service: 'บริการออกแบบโซเชียลมีเดีย',
    },
    profileVisual: {
      followers: 'ผู้ติดตาม 5 คน',
      bio: 'นักออกแบบตกแต่งภายในที่สร้างพื้นที่ที่มีความหมาย',
      location: 'กรุงเทพฯ ประเทศไทย',
      quotes: [
        '“ตัดสินใจจ้างจากผลงานคนนี้เลย งานดีตรงตามรีวิว”',
        '“ตอบไว งานดีมาก มีหลักฐานเชื่อถือได้”',
        '“ตรงบรีฟ งานเรียบร้อย จ้างอีกแน่นอน!”',
        '“รีวิวจริง พร้อมตัวอย่างงานจริง ไม่ต้องเดา”',
      ],
    },
    onboardingModal: {
      title: 'จองชื่อโปรไฟล์ fastwork ของคุณ',
      subtitle: 'สร้างพอร์ตโฟลิโอที่ลูกค้าและ AI ค้นพบได้ พร้อมรับงานทั่วโลก',
      handlePlaceholder: 'yourname',
      cta: 'สร้างโปรไฟล์เลย',
      orDownload: 'หรือสแกน QR เพื่อใช้งานผ่านแอป fastwork.com',
      successTitle: 'จองชื่อเรียบร้อยแล้ว!',
      successBody: (handle) =>
        `โปรไฟล์ fastwork.com/@${handle} พร้อมให้คุณอัปโหลดผลงานและเริ่มรับงานได้ทันที`,
    },
  },
  en: {
    common: {
      getStarted: 'Get started',
      secondaryCta: 'View inspiring profiles',
      close: 'Close',
      earned: 'Earned',
      orders: 'Orders',
      rehires: 'Rehires',
      reviews: 'Reviews',
      rating: 'Rating',
      post: 'Posts',
      services: 'Services',
      about: 'About',
    },
    appBar: {
      message: 'The fastwork.com app is here',
      getApp: 'Get the app',
    },
    app: {
      get: 'Get the app',
      scan: 'Scan to download',
      dismissHint: 'Click anywhere to dismiss',
      dialogLabel: 'Download fastwork.com app',
      qrLabel: 'QR code to download the fastwork.com app',
      badges: {
        'app-store': 'Download on the App Store',
        'google-play': 'Get it on Google Play',
      },
      bandTitle: {
        muted: 'Possibilities in your pocket',
        lead: 'Get the',
        accent: 'fastwork.com app',
      },
      facts: [
        { label: 'Price', value: 'Free' },
        { label: 'Available on', value: 'iOS & Android' },
        { label: 'Category', value: 'Business' },
      ],
    },
    header: {
      primary: 'Primary',
      home: 'fastwork',
      future: 'The future of work is coming. Make sure it knows who you are.',
      operated: 'Operated by Changesea Pte. Ltd. · Singapore',
      copyright: '© 2026 fastwork. All rights reserved.',
      privacy: 'Privacy Policy',
    },
    hero: {
      cards: 'Featured portfolio cards',
      headingLead: 'Show the world',
      headingWhat: 'what',
      headingCanDo: 'can do',
      subtitle: 'In the age of AI, who you are lives in your portfolio.',
      scrollDown: 'Scroll down',
      professions: {
        'sound-composer': 'Sound composer',
        'packaging-designer': 'Packaging designer',
        'ai-video-editor': 'AI video editor',
        artist: 'Artist',
        'web-designer': 'Web designer',
        photographer: 'Photographer',
        'interior-designer': 'Interior designer',
        'graphic-designer': 'Graphic designer',
        'wedding-photographer': 'Wedding photographer',
      },
    },
    people: {
      titleLead: 'People still need',
      titleWord: 'people',
      bodyLead: 'Clients don’t just buy outputs. They buy expertise, experience, taste, and trust.',
      bodyRest: 'That’s why your portfolio matters more than ever.',
      communityText: '3,788 people showcasing their work',
      country: 'Thailand',
      message: 'Message',
    },
    feed: {
      tabs: {
        posts: 'Posts',
        services: 'Services',
        reviews: 'Reviews',
        about: 'About',
      },
      viewAll: 'View all',
      sold: (c) => `Sold ${c}`,
      readMinutes: (m) => `${m} min read`,
      ofFive: '/5',
      verdict: {
        excellent: 'Excellent',
        veryGood: 'Very good',
        good: 'Good',
      },
      dimensions: {
        responseSpeed: 'Response speed',
        serviceQuality: 'Service quality',
        skill: 'Skill',
        value: 'Value',
      },
      summaryTitle: (name) => `Summary of ${name}’s reviews`,
      summarySubtitle: 'Summarized from verified client reviews on fastwork',
      asSeller: 'As a seller',
      allReviews: 'All reviews',
      showMore: 'Show more',
      showLess: 'Show less',
      work: 'Experience',
      education: 'Education',
      skills: 'Skills',
      present: 'Present',
      certificates: 'Certificates',
      languages: 'Languages',
      awards: 'Licenses and awards',
      issued: (d) => `Issued ${d}`,
      issuer: (i) => `Associated with ${i}`,
    },
    profile: {
      showcase: 'fastwork profile showcase',
      occupations: 'Occupations',
      profileOf: (name) => `${name}’s profile`,
      claim: 'Claim',
      followersCount: (c) => `${c} followers`,
    },
    pain: {
      heading: 'Freelancing is hard enough...',
      body: 'Let us handle the problem for you',
      notes: [
        'I use 3 different messengers to talk with different clients.',
        "The client still hasn't paid...",
        'Where should I keep my paperwork?',
        'How do I build a portfolio website?',
        "I don't have any reviews to build credibility...",
        'How do clients pay me?',
        'I hate platform commission...',
        'How to find my next order?',
        'Another quotation to make...',
        'Tax season is coming…',
        'What’s even left after the commission fee?',
        'Need to draft a quotation',
      ],
    },
    commission: {
      titleBase: 'Other platforms keep taking a cut.',
      titleAccent: 'We let you keep more.',
      foundDesktop: 'A client from us?',
      foundCompact: 'A client from us?',
      referralOnly: 'A small connect fee, then you keep 100%',
      referralBody:
        'When we introduce you to a client, we charge an 18% connect fee on what they pay. Once it hits the $100 cap, you keep 100% every time, excluding payment processing fees.',
      yourClient: 'Your client',
      yourClientQuestion: 'Bring your own clients,',
      forever: 'you keep 100%!',
      directBody:
        'Invite them through your profile link and use us to get the job done. 0% connect fee forever, excluding payment processing fees.',
      why: 'Why bring clients to fastwork?',
      message: 'Hi! I found your profile from Explore.',
      referralFee: 'Connect fee',
      earnedFrom: 'Earned from',
    },
    why: {
      closeDialog: 'Close dialog',
      title: 'Why bring your clients to fastwork?',
      intro: 'Discover the benefits of bringing your clients with you.',
      benefits: [
        [
          'Build your reputation',
          'Turn every client project into reviews and credibility that help you win the next one.',
        ],
        [
          'Protect your payment',
          'Work with confidence knowing the payment is secured before you start.',
        ],
        [
          'Keep business in one place',
          'Manage conversations, deliverables, paperwork, payments, and taxes in one workspace.',
        ],
      ],
      footer: 'So why work anywhere else?',
    },
    platform: {
      heading: 'One platform for everything you need',
      documentLead: 'Document',
      documentRest: 'your portfolio and reviews',
      discovered: 'Get discovered.',
      earn: 'Earn',
      more: 'more',
      secure: 'Secure',
      paymentWorldwide: 'payment worldwide',
      keepOrders: 'Keep every order',
      organized: 'Organized',
      paymentProtection: 'Payment protection',
      dailyWithdrawal: 'Daily withdrawal',
    },
    agents: {
      title: 'What do you need help with?',
      from: 'from',
      topics: [
        [
          'Contract needs a lawyer',
          ['Contract review', 'Same-week review of agreements with clear redlines and next steps.'],
          ['Legal consult', 'A working session on contracts, risk, and structure.'],
        ],
        [
          "Ads aren't getting clicks",
          ['Paid ads sprint', 'Rebuild creative, targeting, and landing so spend turns into leads.'],
          ['Ad creative pack', 'Feed and story ads with hooks and variants ready to test.'],
        ],
        [
          'Website feels outdated',
          ['Homepage refresh', 'A clearer hero, offer, and proof for the first screen.'],
          ['Landing page build', 'One focused, fast, mobile-first campaign page.'],
        ],
        [
          'No idea what to post',
          ['30-day content plan', 'Hooks, captions, and a calendar that make posting simple.'],
          ['Content shoot day', 'A batch of on-brand photos and clips for weeks of posts.'],
        ],
      ],
    },
    invoice: {
      metas: [
        'Landing page design + build · 20 Jul 2026',
        'Logo & brand identity · 21 Jul 2026',
        'Social media design pack · 18 Jul 2026',
        'Logo & brand identity · 12 Jul 2026',
      ],
      held: 'Held',
      paid: 'Paid',
      unpaid: 'Unpaid',
      new: 'New',
      inProgress: 'In progress',
      delivered: 'Delivered',
      quotation: 'Quotation',
      validUntil: 'Valid until: 21 Aug 2026',
      service: 'Social media design pack',
    },
    profileVisual: {
      followers: '5 followers',
      bio: 'Interior designer crafting meaningful spaces',
      location: 'Bangkok, Thailand',
      quotes: [
        '“The profile sold me. Delivery matched every review.”',
        '“Fast replies, great work, verified track record.”',
        '“Clear brief, clean execution, definitely rehiring!”',
        '“Honest reviews plus real samples. No guessing.”',
      ],
    },
    onboardingModal: {
      title: 'Claim your fastwork handle',
      subtitle: 'Build a portfolio clients and AI can discover, and get paid worldwide.',
      handlePlaceholder: 'yourname',
      cta: 'Create profile',
      orDownload: 'Or scan the QR code to get the fastwork.com app',
      successTitle: 'Handle reserved!',
      successBody: (handle) =>
        `fastwork.com/@${handle} is ready for your portfolio, services, and clients.`,
    },
  },
  id: {
    common: {
      getStarted: 'Mulai sekarang',
      secondaryCta: 'Lihat profil pilihan',
      close: 'Tutup',
      earned: 'Pendapatan',
      orders: 'Pesanan',
      rehires: 'Klien ulang',
      reviews: 'Ulasan',
      rating: 'Rating',
      post: 'Karya',
      services: 'Layanan',
      about: 'Tentang',
    },
    appBar: {
      message: 'Aplikasi fastwork.com telah hadir',
      getApp: 'Unduh aplikasi',
    },
    app: {
      get: 'Unduh aplikasi',
      scan: 'Pindai untuk mengunduh',
      dismissHint: 'Klik di mana saja untuk menutup',
      dialogLabel: 'Unduh aplikasi fastwork.com',
      qrLabel: 'Kode QR untuk mengunduh aplikasi fastwork.com',
      badges: {
        'app-store': 'Unduh di App Store',
        'google-play': 'Dapatkan di Google Play',
      },
      bandTitle: {
        muted: 'Peluang di genggamanmu',
        lead: 'Langsung di aplikasi',
        accent: 'fastwork.com',
      },
      facts: [
        { label: 'Harga', value: 'Gratis' },
        { label: 'Tersedia di', value: 'iOS & Android' },
        { label: 'Kategori', value: 'Bisnis' },
      ],
    },
    header: {
      primary: 'Menu utama',
      home: 'fastwork',
      future: 'Masa depan kerja telah tiba. Pastikan dunia mengenalmu.',
      operated: 'Dioperasikan oleh Changesea Pte. Ltd. · Singapura',
      copyright: '© 2026 fastwork. Hak cipta dilindungi.',
      privacy: 'Kebijakan Privasi',
    },
    hero: {
      cards: 'Kartu portofolio unggulan',
      headingLead: 'Tunjukkan ke dunia',
      headingWhat: 'apa yang',
      headingCanDo: 'bisa kamu lakukan',
      subtitle: 'Di era AI, siapa dirimu ada di dalam portofoliomu.',
      scrollDown: 'Gulir ke bawah',
      professions: {
        'sound-composer': 'Komposer musik',
        'packaging-designer': 'Desainer kemasan',
        'ai-video-editor': 'Editor video AI',
        artist: 'Seniman',
        'web-designer': 'Desainer web',
        photographer: 'Fotografer',
        'interior-designer': 'Desainer interior',
        'graphic-designer': 'Desainer grafis',
        'wedding-photographer': 'Fotografer pernikahan',
      },
    },
    people: {
      titleLead: 'Orang tetap butuh',
      titleWord: 'orang',
      bodyLead: 'Klien tidak hanya membeli hasil, tapi keahlian, pengalaman, selera, dan kepercayaan.',
      bodyRest: 'Itulah kenapa portofoliomu makin penting.',
      communityText: '3,788 manusia menunjukkan karya mereka',
      country: 'Thailand',
      message: 'Kirim pesan',
    },
    feed: {
      tabs: {
        posts: 'Karya',
        services: 'Layanan',
        reviews: 'Ulasan',
        about: 'Tentang',
      },
      viewAll: 'Lihat semua',
      sold: (c) => `Terjual ${c}`,
      readMinutes: (m) => `Baca ${m} mnt`,
      ofFive: '/5',
      verdict: {
        excellent: 'Luar biasa',
        veryGood: 'Sangat baik',
        good: 'Baik',
      },
      dimensions: {
        responseSpeed: 'Kecepatan balas',
        serviceQuality: 'Kualitas layanan',
        skill: 'Keahlian',
        value: 'Nilai',
      },
      summaryTitle: (name) => `Ringkasan ulasan ${name}`,
      summarySubtitle: 'Dirangkum dari ulasan klien terverifikasi di fastwork',
      asSeller: 'Sebagai penjual',
      allReviews: 'Semua ulasan',
      showMore: 'Selengkapnya',
      showLess: 'Lebih sedikit',
      work: 'Pengalaman kerja',
      education: 'Pendidikan',
      skills: 'Keahlian',
      present: 'Sekarang',
      certificates: 'Sertifikat',
      languages: 'Bahasa',
      awards: 'Lisensi dan penghargaan',
      issued: (d) => `Diterbitkan ${d}`,
      issuer: (i) => `Terkait dengan ${i}`,
    },
    profile: {
      showcase: 'Contoh profil fastwork',
      occupations: 'Profesi',
      profileOf: (name) => `Profil ${name}`,
      claim: 'Klaim',
      followersCount: (c) => `${c} pengikut`,
    },
    pain: {
      heading: 'Jadi freelancer itu memang berat...',
      body: 'Biar kami yang urus sisanya',
      notes: [
        'Harus pakai 3 aplikasi chat untuk tiap klien.',
        'Klien masih belum bayar...',
        'Dokumen kerja harus disimpan di mana?',
        'Gimana cara bikin web portofolio?',
        'Belum ada ulasan untuk bangun kepercayaan...',
        'Gimana klien bayar saya?',
        'Benci potongan komisi platform...',
        'Cari orderan berikutnya di mana?',
        'Harus bikin surat penawaran lagi...',
        'Musim pajak sudah dekat…',
        'Sisa berapa setelah dipotong komisi?',
        'Perlu buat surat penawaran lagi',
      ],
    },
    commission: {
      titleBase: 'Marketplace lain terus ambil komisi.',
      titleAccent: 'Di sini kamu dapat lebih.',
      foundDesktop: 'Klien dari kami?',
      foundCompact: 'Klien dari kami?',
      referralOnly: 'Biaya rekomendasi kecil, setelah itu 100% milikmu',
      referralBody:
        'Jika kami yang membawa klien, komisi hanya 18% sampai batas $100, setelahnya 100% milikmu setiap kali, tidak termasuk biaya pembayaran.',
      yourClient: 'Klien kamu',
      yourClientQuestion: 'Bawa klien kamu,',
      forever: 'terima penuh 100%!',
      directBody:
        'Undang lewat tautan profilmu dan gunakan platform kami tanpa komisi rekomendasi 0% selamanya, tidak termasuk biaya pembayaran.',
      why: 'Kenapa bawa klien ke fastwork?',
      message: 'Halo! Saya menemukan profilmu di fastwork.',
      referralFee: 'Biaya rekomendasi',
      earnedFrom: 'Pendapatan dari',
    },
    why: {
      closeDialog: 'Tutup dialog',
      title: 'Kenapa bawa klien ke fastwork?',
      intro: 'Temukan keuntungan membawa klienmu ke fastwork.',
      benefits: [
        [
          'Bangun reputasimu',
          'Ubah setiap proyek menjadi ulasan dan kredibilitas untuk menang proyek berikutnya.',
        ],
        [
          'Lindungi pembayaranmu',
          'Bekerja dengan tenang karena dana diamankan sebelum kamu mulai.',
        ],
        [
          'Semua bisnis di satu tempat',
          'Kelola chat, file, dokumen, pembayaran, hingga pajak di satu workspace.',
        ],
      ],
      footer: 'Jadi, kenapa kerja di tempat lain?',
    },
    platform: {
      heading: 'Satu platform, semua yang kamu butuhkan',
      documentLead: 'Susun karya',
      documentRest: 'portofolio dan ulasanmu',
      discovered: 'Mudah ditemukan.',
      earn: 'Raih',
      more: 'lebih banyak peluang.',
      secure: 'Pembayaran aman',
      paymentWorldwide: 'dari seluruh dunia',
      keepOrders: 'Kelola setiap pesanan dengan',
      organized: 'Teratur',
      paymentProtection: 'Perlindungan pembayaran',
      dailyWithdrawal: 'Penarikan harian',
    },
    agents: {
      title: 'Butuh bantuan apa?',
      from: 'mulai',
      topics: [
        [
          'Kontrak perlu ditinjau pengacara',
          ['Tinjauan kontrak', 'Tinjauan perjanjian di minggu yang sama dengan koreksi dan langkah lanjut yang jelas.'],
          ['Konsultasi hukum', 'Sesi kerja tentang kontrak, risiko, dan struktur bisnis.'],
        ],
        [
          'Iklan tidak mendapat klik',
          ['Sprint iklan berbayar', 'Bangun ulang materi, target, dan landing page agar anggaran menghasilkan prospek.'],
          ['Layanan materi iklan', 'Iklan feed dan story dengan hook serta variasi yang siap diuji.'],
        ],
        [
          'Situs terlihat ketinggalan zaman',
          ['Penyegaran beranda', 'Hero, penawaran, dan bukti yang lebih jelas untuk layar pertama.'],
          ['Pembuatan landing page', 'Satu halaman kampanye yang fokus, cepat, dan mobile-first.'],
        ],
        [
          'Tidak tahu harus posting apa',
          ['Rencana konten 30 hari', 'Hook, caption, dan kalender yang memudahkan jadwal posting.'],
          ['Hari produksi konten', 'Sekumpulan foto dan klip sesuai merek untuk beberapa minggu.'],
        ],
      ],
    },
    invoice: {
      metas: [
        'Desain & bangun landing page · 20 Jul 2026',
        'Logo & identitas merek · 21 Jul 2026',
        'Paket desain media sosial · 18 Jul 2026',
        'Logo & identitas merek · 12 Jul 2026',
      ],
      held: 'Ditahan',
      paid: 'Dibayar',
      unpaid: 'Belum dibayar',
      new: 'Baru',
      inProgress: 'Diproses',
      delivered: 'Terkirim',
      quotation: 'Penawaran harga',
      validUntil: 'Berlaku hingga: 21 Agu 2026',
      service: 'Paket desain media sosial',
    },
    profileVisual: {
      followers: '5 pengikut',
      bio: 'Desainer interior yang merancang ruang bermakna',
      location: 'Bangkok, Thailand',
      quotes: [
        '“Profilnya meyakinkan. Hasilnya sesuai semua ulasan.”',
        '“Respon cepat, hasil rapi, rekam jejak terpercaya.”',
        '“Sesuai brief, pengerjaan rapi, pasti pesan lagi!”',
        '“Ulasan jujur plus contoh karya nyata.”',
      ],
    },
    onboardingModal: {
      title: 'Klaim nama profil fastwork',
      subtitle: 'Bangun portofolio agar mudah ditemukan klien dan AI.',
      handlePlaceholder: 'namakamu',
      cta: 'Buat profil',
      orDownload: 'Atau pindai QR untuk mengunduh aplikasi fastwork.com',
      successTitle: 'Nama profil berhasil diklaim!',
      successBody: (handle) =>
        `fastwork.com/@${handle} siap untuk portofolio dan layananmu.`,
    },
  },
};
