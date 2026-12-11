import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Expense } from '../types/expense';
import { CategoryIcon, Divider, Empty, SectionHeader, ShareBar, Surface } from '../ui/kit';
import { categoryStyle, color, font, space, text, yen } from '../ui/theme';

export function StatsScreen({ month, monthly, total, budget, categories, multiTag }: {
  month: string; monthly: Expense[]; total: number; budget: number; categories: { name: string; value: number }[]; multiTag: boolean;
}) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const daysInMonth = new Date(y, m, 0).getDate();
  const now = new Date();
  const isCurrent = now.getFullYear() === y && now.getMonth() + 1 === m;
  const elapsed = isCurrent ? now.getDate() : daysInMonth;
  const daily = useMemo(() => {
    const sums = Array.from({ length: daysInMonth }, () => 0);
    for (const e of monthly) { const d = Number(e.date.slice(8, 10)); if (d >= 1 && d <= daysInMonth) sums[d - 1]! += Number(e.amount); }
    return sums;
  }, [monthly, daysInMonth]);
  const peak = Math.max(...daily, 1);
  const stores = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();
    for (const e of monthly) { const v = map.get(e.storeName) ?? { total: 0, count: 0 }; map.set(e.storeName, { total: v.total + Number(e.amount), count: v.count + 1 }); }
    return [...map.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 5);
  }, [monthly]);
  const shareBase = categories.reduce((sum, c) => sum + c.value, 0);

  if (!monthly.length) return <Surface><Empty icon="pie-chart-outline" title={`${m}月の支出はまだありません`} hint="保存すると、ここに内訳が表示されます。" /></Surface>;

  return <>
    <Surface style={s.hero}>
      <Text style={text.label}>{m}月の合計</Text>
      <Text style={s.total}>{yen(total)}</Text>
      <View style={s.kpis}>
        <Kpi label="件数" value={`${monthly.length}件`} />
        <Kpi label="1日あたり" value={yen(total / Math.max(1, elapsed))} />
        {budget > 0 && <Kpi label="予算の" value={`${Math.round((total / budget) * 100)}%`} warn={total > budget} />}
      </View>
    </Surface>

    <SectionHeader title="日別" />
    <Surface style={s.chartBox}>
      <View style={s.chart}>
        {daily.map((v, i) => <View key={i} style={s.col}>
          <View style={[s.bar, { height: v ? Math.max(3, (v / peak) * 96) : 2, backgroundColor: v ? (isCurrent && i + 1 === now.getDate() ? color.ikura : color.inkSoft) : color.line }]} />
        </View>)}
      </View>
      <View style={s.axis}><Text style={s.axisText}>1日</Text><Text style={s.axisText}>15日</Text><Text style={s.axisText}>{daysInMonth}日</Text></View>
      <Text style={[text.small, { marginTop: 6 }]}>最も多い日：{daily.indexOf(Math.max(...daily)) + 1}日（{yen(Math.max(...daily))}）</Text>
    </Surface>

    <SectionHeader title="カテゴリ" />
    <Surface>
      {categories.map((c, i) => <View key={c.name}>
        {i > 0 && <Divider inset={56} />}
        <View style={s.catRow}>
          <CategoryIcon name={c.name} size={30} />
          <View style={{ flex: 1, gap: 6 }}>
            <View style={s.catLine}><Text style={s.catName}>{c.name}</Text><Text style={s.catAmount}>{yen(c.value)}</Text></View>
            <View style={s.catLine}><View style={{ flex: 1 }}><ShareBar value={c.value} max={shareBase} tint={categoryStyle(c.name).tint} /></View><Text style={s.pct}>{shareBase ? Math.round((c.value / shareBase) * 100) : 0}%</Text></View>
          </View>
        </View>
      </View>)}
      {multiTag && <Text style={s.footnote}>複数カテゴリの支出は、それぞれのカテゴリに全額を計上しているため、合計は月の支出より大きくなることがあります。</Text>}
    </Surface>

    <SectionHeader title="よく使うお店" />
    <Surface>
      {stores.map(([name, v], i) => <View key={name}>
        {i > 0 && <Divider inset={space.md} />}
        <View style={s.storeRow}><Text style={s.rank}>{i + 1}</Text><Text style={s.storeName} numberOfLines={1}>{name}</Text><Text style={text.small}>{v.count}回</Text><Text style={s.catAmount}>{yen(v.total)}</Text></View>
      </View>)}
    </Surface>
  </>;
}

function Kpi({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return <View style={s.kpi}><Text style={text.small}>{label}</Text><Text style={[s.kpiValue, warn && { color: color.danger }]}>{value}</Text></View>;
}

const s = StyleSheet.create({
  hero: { padding: space.xl, gap: 6 },
  total: { fontFamily: font.displayHeavy, fontSize: 36, color: color.ink, letterSpacing: -0.8 },
  kpis: { flexDirection: 'row', gap: space.sm, marginTop: 6 },
  kpi: { flex: 1, backgroundColor: color.sunken, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10, gap: 2 },
  kpiValue: { fontFamily: font.number, fontSize: 16, color: color.ink },
  chartBox: { padding: space.lg },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 100, gap: 2 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  bar: { width: '100%', borderRadius: 2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  axisText: { fontSize: 10, color: color.muted },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md },
  catLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  catName: { fontSize: 14, fontWeight: '700', color: color.ink },
  catAmount: { fontFamily: font.number, fontSize: 15, color: color.ink },
  pct: { fontSize: 11, color: color.muted, width: 32, textAlign: 'right' },
  footnote: { ...text.small, fontSize: 11, padding: space.md, paddingTop: 0 },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 12, paddingHorizontal: space.md },
  rank: { fontFamily: font.number, fontSize: 13, color: color.faint, width: 14 },
  storeName: { flex: 1, fontSize: 14, fontWeight: '700', color: color.ink },
});
