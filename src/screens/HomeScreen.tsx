import { StyleSheet, Text, View } from 'react-native';
import type { Expense } from '../types/expense';
import { Beads, CategoryIcon, Divider, Empty, ExpenseRow, SectionHeader, Surface } from '../ui/kit';
import { categoryStyle, color, font, space, text, yen } from '../ui/theme';

type Totals = { name: string; value: number }[];

export function HomeScreen({ monthNumber, total, budget, count, categories, multiTag, recent, edit, remove }: {
  monthNumber: number; total: number; budget: number; count: number; categories: Totals; multiTag: boolean; recent: Expense[];
  edit: (e: Expense) => void; remove: (e: Expense) => void;
}) {
  const left = budget - total;
  const ratio = budget ? total / budget : 0;
  const top = categories.slice(0, 5);
  const shareBase = categories.reduce((sum, c) => sum + c.value, 0);
  return <>
    <Surface style={s.hero}>
      <View style={s.heroTop}><Text style={text.label}>{monthNumber}月の支出</Text><Text style={text.small}>{count}件</Text></View>
      <Text style={s.total} accessibilityRole="header">{yen(total)}</Text>
      {budget > 0 && <>
        <Beads ratio={ratio} />
        <View style={s.budgetRow}>
          <Text style={[s.left, left < 0 && { color: color.danger }]}>{left >= 0 ? `残り ${yen(left)}` : `${yen(-left)} オーバー`}</Text>
          <Text style={text.small}>予算 {yen(budget)}</Text>
        </View>
      </>}
    </Surface>

    {top.length > 0 && <>
      <SectionHeader title="カテゴリ" />
      <Surface>
        <View style={s.stack}>
          {categories.map((c) => <View key={c.name} style={{ flex: c.value, backgroundColor: categoryStyle(c.name).tint }} />)}
        </View>
        {top.map((c, i) => <View key={c.name}>
          {i > 0 && <Divider inset={56} />}
          <View style={s.catRow}>
            <CategoryIcon name={c.name} size={30} />
            <Text style={s.catName}>{c.name}</Text>
            <Text style={s.catPct}>{shareBase ? Math.round((c.value / shareBase) * 100) : 0}%</Text>
            <Text style={s.catAmount}>{yen(c.value)}</Text>
          </View>
        </View>)}
        {multiTag && <Text style={s.footnote}>複数カテゴリの支出は、それぞれのカテゴリに全額を計上しています。</Text>}
      </Surface>
    </>}

    <SectionHeader title="最近の支出" />
    <Surface>
      {recent.length ? recent.map((item, i) => <View key={item.id}>
        {i > 0 && <Divider inset={58} />}
        <ExpenseRow item={item} onPress={() => edit(item)} onLongPress={() => remove(item)} />
      </View>) : <Empty icon="receipt-outline" title="まだ支出がありません" hint="右下のカメラでレシートを撮るか、ペンのボタンから手入力できます。" />}
    </Surface>
  </>;
}

const s = StyleSheet.create({
  hero: { padding: space.xl, paddingTop: space.lg, gap: 10 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  total: { fontFamily: font.displayHeavy, fontSize: 42, color: color.ink, letterSpacing: -1, lineHeight: 48 },
  budgetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  left: { fontSize: 14, fontWeight: '800', color: color.ink },
  stack: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', margin: space.md, marginBottom: space.xs, gap: 2 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 8, paddingHorizontal: space.md },
  catName: { flex: 1, fontSize: 14, fontWeight: '700', color: color.ink },
  catPct: { fontSize: 12, color: color.muted, width: 40, textAlign: 'right' },
  catAmount: { fontFamily: font.number, fontSize: 15, color: color.ink, minWidth: 74, textAlign: 'right' },
  footnote: { ...text.small, fontSize: 11, paddingHorizontal: space.md, paddingBottom: space.md, paddingTop: 2 },
});
