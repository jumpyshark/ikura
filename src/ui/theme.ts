import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

/**
 * ikura design tokens.
 * Base: rice-white page, white surfaces, lacquer-black text. One accent: ikura orange,
 * reserved for the budget beads, the camera button and the active tab.
 */
export const color = {
  page: '#F2F2EF',
  surface: '#FFFFFF',
  sunken: '#F2F2EF',
  line: '#E7E5E1',
  ink: '#1E1617',
  inkSoft: '#4B4345',
  muted: '#8A8285',
  faint: '#B9B3B4',
  ikura: '#F2541B',
  ikuraDeep: '#C9400F',
  ikuraSoft: '#FFE6DA',
  bead: '#F7E3DA',
  danger: '#D2332A',
  dangerSoft: '#FDECEA',
  ok: '#2E8A63',
} as const;

export const radius = { sm: 10, md: 14, lg: 20, xl: 26, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;

/** Outfit for the wordmark and amounts; Japanese text uses the system font. */
export const font = {
  display: 'Outfit_700Bold',
  displayHeavy: 'Outfit_800ExtraBold',
  number: 'Outfit_600SemiBold',
} as const;

export const text = {
  title: { fontSize: 20, fontWeight: '800' as const, color: color.ink, letterSpacing: -0.2 },
  section: { fontSize: 15, fontWeight: '800' as const, color: color.ink },
  body: { fontSize: 15, color: color.ink },
  label: { fontSize: 12, fontWeight: '700' as const, color: color.muted },
  small: { fontSize: 12, color: color.muted },
};

type IconName = ComponentProps<typeof Ionicons>['name'];
export type CategoryStyle = { icon: IconName; tint: string; soft: string };

const fixed: Record<string, CategoryStyle> = {
  食費: { icon: 'restaurant', tint: '#E29A2E', soft: '#FBF0DC' },
  日用品: { icon: 'basket', tint: '#2A9384', soft: '#DDF1EE' },
  交通費: { icon: 'train', tint: '#4A67CF', soft: '#E3E8F8' },
  娯楽: { icon: 'game-controller', tint: '#9A55C4', soft: '#F0E4F7' },
  医療: { icon: 'medkit', tint: '#D9466F', soft: '#FAE2E9' },
  その他: { icon: 'ellipsis-horizontal', tint: '#7D8590', soft: '#ECEEF0' },
};

/** Icons for categories users commonly add themselves. */
const byWord: Array<[RegExp, IconName]> = [
  [/住|家賃|ローン/, 'home'], [/通信|携帯|スマホ|ネット/, 'phone-portrait'], [/服|衣|ファッション/, 'shirt'],
  [/美容|コスメ|ヘア/, 'cut'], [/教育|学|本|書籍/, 'school'], [/旅|トラベル/, 'airplane'], [/ペット|犬|猫/, 'paw'],
  [/交際|プレゼント|ギフト/, 'gift'], [/趣味/, 'color-palette'], [/光熱|電気|ガス|水道/, 'flash'], [/保険/, 'shield-checkmark'],
  [/子|ベビー/, 'happy'], [/車|ガソリン/, 'car'], [/税|手数料/, 'receipt'], [/カフェ|コーヒー/, 'cafe'], [/酒|飲み/, 'beer'],
];
const extraTints: Array<[string, string]> = [['#3F8FBF', '#DFEEF7'], ['#C2793A', '#F7E9DC'], ['#5E9E3C', '#E5F2DD'], ['#B1497F', '#F6E1EC'], ['#6B6FCF', '#E7E7F8'], ['#A08A2C', '#F3EEDA']];

export function categoryStyle(name: string): CategoryStyle {
  const known = fixed[name];
  if (known) return known;
  const icon = byWord.find(([re]) => re.test(name))?.[1] ?? 'pricetag';
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  const [tint, soft] = extraTints[hash % extraTints.length]!;
  return { icon, tint, soft };
}

export const yen = (n: number) => `¥${Math.round(n).toLocaleString('ja-JP')}`;
const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
/** "12月7日（月）" from YYYY-MM-DD. */
export function dayLabel(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  return `${m}月${d}日（${weekdays[new Date(y, m - 1, d).getDay()]}）`;
}
/** "12/7" from YYYY-MM-DD. */
export const shortDate = (date: string) => { const [, m, d] = date.split('-').map(Number); return m && d ? `${m}/${d}` : date; };
