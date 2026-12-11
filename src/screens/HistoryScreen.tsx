import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Expense } from '../types/expense';
import { Chip, Divider, Empty, ExpenseRow, MonthSwitcher, Surface } from '../ui/kit';
import { color, dayLabel, font, radius, space, text, yen } from '../ui/theme';

export function HistoryScreen({ all, setAll, monthText, prevMonth, nextMonth, query, setQuery, filter, setFilter, categories, items, edit, remove }: {
  all: boolean; setAll: (v: boolean) => void; monthText: string; prevMonth: () => void; nextMonth: () => void;
  query: string; setQuery: (q: string) => void; filter: string; setFilter: (f: string) => void; categories: string[];
  items: Expense[]; edit: (e: Expense) => void; remove: (e: Expense) => void;
}) {
  const days = useMemo(() => {
    const groups = new Map<string, Expense[]>();
    for (const item of items) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
    return [...groups.entries()];
  }, [items]);
  const total = items.reduce((sum, e) => sum + Number(e.amount), 0);

  return <>
    <View style={s.search}>
      <Ionicons name="search" size={17} color={color.muted} />
      <TextInput style={s.searchInput} placeholder="店舗・メモ・支払方法" placeholderTextColor={color.faint} value={query} onChangeText={setQuery} accessibilityLabel="検索" />
      {query ? <Pressable accessibilityLabel="検索をクリア" hitSlop={8} onPress={() => setQuery('')}><Ionicons name="close-circle" size={17} color={color.faint} /></Pressable> : null}
    </View>

    <View style={s.periodRow}>
      <View style={s.segment}>
        {([[true, '全期間'], [false, '月別']] as const).map(([value, label]) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: all === value }} onPress={() => setAll(value)} style={[s.segmentItem, all === value && s.segmentActive]}>
          <Text style={[s.segmentText, all === value && s.segmentTextActive]}>{label}</Text>
        </Pressable>)}
      </View>
      {!all && <MonthSwitcher label={monthText} onPrev={prevMonth} onNext={nextMonth} />}
    </View>

    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
      <Chip small label="すべて" active={filter === 'すべて'} onPress={() => setFilter('すべて')} />
      {categories.map((c) => <Chip small category key={c} label={c} active={filter === c} onPress={() => setFilter(filter === c ? 'すべて' : c)} />)}
    </ScrollView>

    <View style={s.summary}><Text style={text.small}>{items.length}件</Text><Text style={s.summaryTotal}>{yen(total)}</Text></View>

    {days.length ? days.map(([date, rows]) => <View key={date} style={{ marginBottom: space.md }}>
      <View style={s.dayHeader}>
        <Text style={s.dayLabel}>{dayLabel(date)}</Text>
        <Text style={s.dayTotal}>{yen(rows.reduce((sum, e) => sum + Number(e.amount), 0))}</Text>
      </View>
      <Surface>
        {rows.map((item, i) => <View key={item.id}>
          {i > 0 && <Divider inset={58} />}
          <ExpenseRow item={item} showDate={false} onPress={() => edit(item)} onLongPress={() => remove(item)} />
        </View>)}
      </Surface>
    </View>) : <Surface><Empty icon={query || filter !== 'すべて' ? 'search-outline' : 'receipt-outline'} title={query || filter !== 'すべて' ? '一致する支出はありません' : all ? '保存した支出はありません' : 'この月の支出はありません'} /></Surface>}
    {items.length > 0 && <Text style={s.tip}>長押しで削除できます</Text>}
  </>;
}

const s = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.surface, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, paddingHorizontal: space.md, height: 42 },
  searchInput: { flex: 1, fontSize: 15, color: color.ink, height: '100%' },
  periodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md, gap: space.sm },
  segment: { flexDirection: 'row', backgroundColor: '#E6E5E1', borderRadius: radius.pill, padding: 3 },
  segmentItem: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: radius.pill },
  segmentActive: { backgroundColor: color.surface },
  segmentText: { fontSize: 13, fontWeight: '700', color: color.muted },
  segmentTextActive: { color: color.ink },
  chips: { gap: 6, paddingVertical: space.md },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 2, marginBottom: space.sm },
  summaryTotal: { fontFamily: font.number, fontSize: 15, color: color.inkSoft },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginBottom: 6 },
  dayLabel: { fontSize: 13, fontWeight: '800', color: color.inkSoft },
  dayTotal: { fontFamily: font.number, fontSize: 13, color: color.muted },
  tip: { ...text.small, textAlign: 'center', marginTop: space.sm },
});
