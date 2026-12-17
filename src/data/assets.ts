import type { TeamScore } from '../types/show.ts';

export const ASSETS = {
  diwanBg: '/src/assets/images/hero_diwan_stage_1797533469609.jpg',
  heroCouple: '/src/assets/images/hero_couple_tea_1797533471218.jpg',
  hajjPortrait: '/src/assets/images/hajj_tea_warm_1797533474132.jpg',
  hajjehPortrait: '/src/assets/images/hajjeh_tea_warm_1797533476156.jpg',
  scandalCouple: '/src/assets/images/couple_scandal_react_1797533478425.jpg',
  finaleCouple: '/src/assets/images/couple_finale_tea_1797533478741.jpg',
} as const;

export const DEFAULT_TEAMS: TeamScore[] = [
  { id: 'maker', name: 'المكر', points: 0 },
  { id: 'sakhnin', name: 'سخنين', points: 0 },
  { id: 'eilabun', name: 'عيلبون', points: 0 },
  {
    id: 'rest',
    name: 'باقي الصف',
    sublabel: 'عرّابة · دير حنّا · طمرة · شعب · كفر ياسيف',
    points: 0,
  },
];

export const LIFELINE_DEFS = [
  {
    id: 'call' as const,
    number: '1',
    title: 'اتّصل بالمعلّمة أو بمحمود',
    description: 'رنّة 5 ثواني ومدة حكي 30 ثانية بس',
  },
  {
    id: 'student' as const,
    number: '2',
    title: 'فزعة طالب من الصف',
    description: 'من المكر أو سخنين أو عيلبون أو باقي الصف',
  },
  {
    id: 'hint' as const,
    number: '3',
    title: 'تلميح صغير للمعنى',
    description: 'تلميح من الحج والحجة (وأكبس كمان لتلميح أعمق)',
  },
  {
    id: 'otherClass' as const,
    number: '4',
    title: 'فزعة طالب من صف تاني',
    description: 'سابع 1 – سابع 4 أو صف عشوائي منهن',
  },
];
