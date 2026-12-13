export interface HeroCardConfig {
  id: string;
  name: string;
  role?: string;
  location: string;
  avatar: string;
  cover: string;
  left: number;
  top: number;
  width: number;
  height: number;
  rotate: number;
  float?: boolean;
  enterDelay: number;
}

export const HERO_CARDS: HeroCardConfig[] = [
  {
    id: 'chapavich',
    name: 'Chapavich Temnitikul',
    role: 'sound-composer',
    location: 'Bangkok',
    avatar: '/selling/hero/chapavich-avatar.jpg',
    cover: '/selling/hero/chapavich-cover.jpg',
    left: -27,
    top: 71.6,
    width: 195,
    height: 243,
    rotate: 3.05,
    enterDelay: 1,
  },
  {
    id: 'buttercup',
    name: 'buttercup',
    role: 'packaging-designer',
    location: 'Bangkok',
    avatar: '/selling/hero/buttercup-avatar.jpg',
    cover: '/selling/hero/buttercup-cover.jpg',
    left: 1155.1,
    top: -66,
    width: 193,
    height: 240,
    rotate: 4,
    enterDelay: 0,
  },
  {
    id: 'leobeer',
    name: 'LEOBEER',
    role: 'ai-video-editor',
    location: 'Bangkok',
    avatar: '/selling/sellers/ai-video-editor/avatar.jpg',
    cover: '/selling/hero/leobeer-cover.jpg',
    left: 128.1,
    top: -54,
    width: 193,
    height: 240,
    rotate: 4,
    enterDelay: 0,
  },
  {
    id: 'slayalldeep',
    name: 'Slayalldeep',
    role: 'artist',
    location: 'Jakarta',
    avatar: '/selling/hero/slayalldeep-avatar.jpg',
    cover: '/selling/hero/slayalldeep-cover.jpg',
    left: 197.2,
    top: 211.7,
    width: 203,
    height: 252,
    rotate: -2,
    enterDelay: 2,
  },
  {
    id: 'bold',
    name: 'Bold Sarunyoo',
    role: 'web-designer',
    location: 'Bangkok',
    avatar: '/selling/sellers/ux-ui-designer/avatar.jpg',
    cover: '/selling/hero/bold-cover.jpg',
    left: -10.9,
    top: 346.6,
    width: 238,
    height: 297,
    rotate: 4,
    float: true,
    enterDelay: 3,
  },
  {
    id: 'weng',
    name: 'Weng Kitsana',
    role: 'photographer',
    location: 'San Francisco',
    avatar: '/selling/hero/weng-avatar.jpg',
    cover: '/selling/hero/weng-cover.jpg',
    left: 80.7,
    top: 525.6,
    width: 258,
    height: 322,
    rotate: 3.05,
    enterDelay: 4,
  },
  {
    id: 'pakincht',
    name: 'Pakincht',
    location: 'Bangkok',
    avatar: '/selling/hero/pakincht-avatar.jpg',
    cover: '/selling/hero/pakincht-cover.jpg',
    left: 1154.4,
    top: 606.2,
    width: 214,
    height: 266,
    rotate: 3.81,
    enterDelay: 4,
  },
  {
    id: 'peter',
    name: 'Peter Sato',
    role: 'interior-designer',
    location: 'Osaka',
    avatar: '/selling/hero/peter-avatar.jpg',
    cover: '/selling/hero/peter-cover.jpg',
    left: 1305.1,
    top: 50,
    width: 193,
    height: 240,
    rotate: 4,
    enterDelay: 1,
  },
  {
    id: 'mod',
    name: 'MOD SUPACHA',
    role: 'graphic-designer',
    location: 'Bangkok',
    avatar: '/selling/hero/mod-avatar.jpg',
    cover: '/selling/hero/mod-cover.jpg',
    left: 1346.9,
    top: 507.5,
    width: 190,
    height: 235,
    rotate: -4,
    enterDelay: 3,
  },
  {
    id: 'nam',
    name: 'Nguyen Van Nam',
    role: 'wedding-photographer',
    location: 'Ho Chi Minh',
    avatar: '/selling/hero/nam-avatar.jpg',
    cover: '/selling/hero/nam-cover.jpg',
    left: 1273,
    top: 265,
    width: 230,
    height: 287,
    rotate: -5.18,
    float: true,
    enterDelay: 2,
  },
];

export const COMPACT_HERO_SLOTS = [
  { slot: 'is-a', id: 'leobeer', rotate: -2 },
  { slot: 'is-b', id: 'bold', rotate: 4 },
  { slot: 'is-d', id: 'weng', rotate: 2 },
  { slot: 'is-e', id: 'mod', rotate: -4 },
];

export const MORPH_COLUMNS: { offset: string; items: [string, number][] }[] = [
  {
    offset: '-30%',
    items: [
      ['/selling/media/post-1.png', 360],
      ['/selling/media/cover-cafe.jpg', 212],
      ['/selling/roles/graphic-designer.png', 349],
      ['/selling/media/service-kitchen.png', 167],
      ['/selling/work/work-a.jpg', 212],
    ],
  },
  {
    offset: '-33%',
    items: [
      ['/selling/media/post-2.png', 360],
      ['/selling/profile/portfolio-1.jpg', 360],
      ['/selling/media/post-4.jpg', 360],
      ['/selling/roles/architect.png', 224],
    ],
  },
  {
    offset: '-19%',
    items: [
      ['/selling/media/avatar-cat.png', 295],
      ['/selling/media/post-3.png', 527],
      ['/selling/work/work-c.jpg', 394],
      ['/selling/media/service-cafe.png', 360],
    ],
  },
  {
    offset: '-33%',
    items: [
      ['/selling/roles/software-engineer.png', 360],
      ['/selling/media/post-5.jpg', 443],
      ['/selling/work/work-e.jpg', 221],
      ['/selling/profile/portfolio-2.jpg', 525],
    ],
  },
  {
    offset: '-11%',
    items: [
      ['/selling/roles/web-developer.png', 360],
      ['/selling/profile/portfolio-3.jpg', 360],
      ['/selling/work/work-f.jpg', 417],
      ['/selling/roles/project-manager.png', 360],
    ],
  },
];
