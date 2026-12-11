import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Expense } from '../types/expense';
import { tagsOf } from '../services/expenseHelpers';
import { categoryStyle, color, font, radius, shortDate, space, text, yen } from './theme';
import { useUiPrefs } from './prefs';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** White grouped surface. Rows inside are separated by hairlines, not gaps. */
export function Surface({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[k.surface, style]}>{children}</View>;
}
export function Divider({ inset = 0 }: { inset?: number }) { return <View style={[k.divider, { marginLeft: inset }]} />; }

export function SectionHeader({ title, right }: { title: string; right?: ReactNode }) {
  return <View style={k.sectionHeader}><Text style={text.section}>{title}</Text>{right}</View>;
}

export function CategoryIcon({ name, size = 34 }: { name: string; size?: number }) {
  const c = categoryStyle(name);
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
    <Ionicons name={c.icon} size={Math.round(size * 0.5)} color={c.tint} />
  </View>;
}

/** One expense in a grouped list: category icon, store, date/payment, amount. */
export function ExpenseRow({ item, onPress, onLongPress, showDate = true }: { item: Expense; onPress?: () => void; onLongPress?: () => void; showDate?: boolean }) {
  const tags = tagsOf(item);
  return <Pressable accessibilityRole="button" accessibilityHint="長押しで削除" onPress={onPress} onLongPress={onLongPress} delayLongPress={350} style={({ pressed }) => [k.row, pressed && { backgroundColor: color.sunken }]}>
    <CategoryIcon name={tags[0]!} />
    <View style={k.rowBody}>
      <Text style={k.rowTitle} numberOfLines={1}>{item.storeName}</Text>
      <View style={k.rowMeta}>
        {showDate && <Text style={text.small}>{shortDate(item.date)}</Text>}
        {item.paymentMethod && item.paymentMethod !== '未設定' ? <Text style={text.small} numberOfLines={1}>{item.paymentMethod}</Text> : null}
        {tags.length > 1 && <Text style={[text.small, { color: categoryStyle(tags[1]!).tint }]}>＋{tags.slice(1).join('・')}</Text>}
      </View>
    </View>
    <Text style={k.rowAmount}>{yen(Number(item.amount))}</Text>
  </Pressable>;
}

export function MonthSwitcher({ label, onPrev, onNext }: { label: string; onPrev: () => void; onNext: () => void }) {
  return <View style={k.month}>
    <Pressable accessibilityRole="button" accessibilityLabel="前の月" hitSlop={8} onPress={onPrev} style={k.monthArrow}><Ionicons name="chevron-back" size={18} color={color.inkSoft} /></Pressable>
    <Text style={k.monthLabel}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="次の月" hitSlop={8} onPress={onNext} style={k.monthArrow}><Ionicons name="chevron-forward" size={18} color={color.inkSoft} /></Pressable>
  </View>;
}

/** Budget as ikura beads: each bead is 1/count of the budget; filled beads are spent. Over budget turns the row red. */
export function Beads({ ratio, count = 20 }: { ratio: number; count?: number }) {
  const filled = Math.min(count, Math.round(Math.max(0, ratio) * count));
  const over = ratio > 1;
  return <View accessibilityLabel={`予算の${Math.round(ratio * 100)}%を使用`} style={k.beads}>
    {Array.from({ length: count }, (_, i) => {
      const on = i < filled;
      return <View key={i} style={[k.bead, on && { backgroundColor: over ? color.danger : color.ikura }]}>
        {on && <View style={k.beadShine} />}
      </View>;
    })}
  </View>;
}

export function Chip({ label, active, onPress, category = false, small = false }: { label: string; active: boolean; onPress: () => void; category?: boolean; small?: boolean }) {
  const c = category ? categoryStyle(label) : undefined;
  return <Pressable accessibilityRole={category ? 'checkbox' : 'button'} accessibilityState={category ? { checked: active } : { selected: active }} onPress={onPress}
    style={[k.chip, small && k.chipSmall, active && (c ? { backgroundColor: c.soft, borderColor: c.tint } : k.chipActive)]}>
    {c && <Ionicons name={c.icon} size={14} color={active ? c.tint : color.muted} />}
    <Text style={[k.chipText, small && { fontSize: 12 }, active && (c ? { color: color.ink, fontWeight: '800' } : k.chipTextActive)]}>{label}</Text>
  </Pressable>;
}

export function Field({ label, value, onChange, numeric = false, required = false, attention = false, notes = [], placeholder, right }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean; required?: boolean; attention?: boolean; notes?: string[]; placeholder?: string; right?: ReactNode }) {
  const missing = required && !value.trim();
  const flagged = missing || attention || notes.length > 0;
  return <View style={k.field}>
    <View style={k.labelRow}>
      <Text style={text.label}>{label}</Text>
      {flagged ? <Flag text={missing ? '入力が必要です' : '要確認'} /> : right}
    </View>
    <TextInput accessibilityLabel={label} style={[k.input, flagged && k.inputFlagged]} value={value} onChangeText={onChange} placeholder={placeholder} keyboardType={numeric ? 'numeric' : 'default'} placeholderTextColor={color.faint} />
    {notes.map((note) => <Text key={note} style={k.note}>{note}</Text>)}
  </View>;
}

export function Flag({ text: label }: { text: string }) {
  return <View style={k.flag}><Ionicons name="alert-circle" size={14} color={color.danger} /><Text style={k.flagText}>{label}</Text></View>;
}

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet';

/**
 * The one button used everywhere: an icon, plus its label when 設定 > ボタンに文字を表示 is on.
 * Buttons whose text carries information (counts, amounts, less obvious tools) pass `keepLabel`.
 * The label is always the accessibility label, so screen readers announce it either way.
 * primary = the main action (ikura orange), secondary = neutral, danger = delete/discard, quiet = low-emphasis.
 * Put related actions side by side in a <ButtonRow>; give the main one `grow`.
 */
export function Button({ label, icon, onPress, variant = 'secondary', size = 'md', disabled = false, grow = false, keepLabel = false, accessibilityLabel }: {
  label: string; icon: IconName; onPress: () => void; variant?: ButtonVariant; size?: 'sm' | 'md'; disabled?: boolean; grow?: boolean; keepLabel?: boolean; accessibilityLabel?: string;
}) {
  const v = buttonVariants[variant];
  const { showButtonLabels } = useUiPrefs();
  const showLabel = keepLabel || showButtonLabels;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    hitSlop={showLabel ? undefined : 4}
    style={({ pressed }) => [k.button, size === 'sm' && k.buttonSm, !showLabel && !grow && (size === 'sm' ? k.iconOnlySm : k.iconOnly), { backgroundColor: pressed ? v.pressed : v.bg }, grow && k.grow, disabled && { opacity: 0.4 }]}>
    <Ionicons name={icon} size={showLabel ? (size === 'sm' ? 15 : 19) : (size === 'sm' ? 17 : 23)} color={v.fg} />
    {showLabel && <Text style={[k.buttonText, size === 'sm' && k.buttonTextSm, { color: v.fg }]} numberOfLines={1}>{label}</Text>}
  </Pressable>;
}
const buttonVariants: Record<ButtonVariant, { bg: string; pressed: string; fg: string }> = {
  primary: { bg: color.ikura, pressed: color.ikuraDeep, fg: '#FFFFFF' },
  secondary: { bg: '#ECEBE7', pressed: '#E1DFDA', fg: color.ink },
  danger: { bg: color.dangerSoft, pressed: '#F8D8D4', fg: color.danger },
  quiet: { bg: 'transparent', pressed: color.sunken, fg: color.inkSoft },
};
export function ButtonRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[k.buttonRow, style]}>{children}</View>;
}

export function Empty({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  return <View style={k.empty}><Ionicons name={icon} size={28} color={color.faint} /><Text style={k.emptyTitle}>{title}</Text>{hint && <Text style={[text.small, { textAlign: 'center' }]}>{hint}</Text>}</View>;
}

/** Thin bar showing a share of a total. */
export function ShareBar({ value, max, tint }: { value: number; max: number; tint: string }) {
  return <View style={k.track}><View style={{ height: '100%', borderRadius: 3, backgroundColor: tint, width: `${max ? Math.min(100, Math.max(2, (value / max) * 100)) : 0}%` }} /></View>;
}

export const k = StyleSheet.create({
  surface: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.line },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: color.ink },
  rowMeta: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  rowAmount: { fontFamily: font.number, fontSize: 16, color: color.ink },
  month: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, paddingHorizontal: 4, height: 36 },
  monthArrow: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { fontSize: 14, fontWeight: '800', color: color.ink, minWidth: 82, textAlign: 'center' },
  beads: { flexDirection: 'row', gap: 4 },
  bead: { flex: 1, aspectRatio: 1, maxWidth: 16, borderRadius: 99, backgroundColor: color.bead },
  beadShine: { position: 'absolute', top: '16%', left: '22%', width: '30%', height: '30%', borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.75)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, paddingVertical: 7, paddingHorizontal: 12, borderRadius: radius.pill },
  chipSmall: { paddingVertical: 5, paddingHorizontal: 10 },
  chipActive: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { color: color.inkSoft, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: 'white', fontWeight: '800' },
  field: { marginBottom: space.md },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  input: { minWidth: 0, backgroundColor: color.sunken, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14, fontSize: 16, color: color.ink, borderWidth: 1.5, borderColor: 'transparent' },
  inputFlagged: { borderColor: color.danger, backgroundColor: color.dangerSoft },
  note: { color: color.danger, fontSize: 12, lineHeight: 17, marginTop: 6 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  flagText: { color: color.danger, fontSize: 12, fontWeight: '800' },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, paddingHorizontal: 14, borderRadius: radius.md, flexShrink: 1, minWidth: 0 },
  buttonSm: { height: 34, paddingHorizontal: 11, gap: 4, borderRadius: radius.sm },
  iconOnly: { width: 54, paddingHorizontal: 0 },
  /** The main action in a row takes all remaining width. */
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 120 },
  iconOnlySm: { width: 34, paddingHorizontal: 0 },
  buttonText: { fontSize: 14, fontWeight: '800' },
  buttonTextSm: { fontSize: 12.5 },
  buttonRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 28, paddingHorizontal: space.xl },
  emptyTitle: { fontSize: 14, fontWeight: '700', color: color.inkSoft },
  track: { height: 6, backgroundColor: color.sunken, borderRadius: 3, overflow: 'hidden' },
});
