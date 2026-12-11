import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ExpenseDraft } from '../types/expense';
import { transactionLabels, type TransactionKind } from '../services/payments';
import { isSavable, tagsOf } from '../services/expenseHelpers';

export type BatchRow = { key: string; draft: ExpenseDraft; kind: TransactionKind; imageUri: string; selected: boolean };

/** Purchases (and card payments still being confirmed) are ticked by default; top-ups, transfers, income and refunds are not. */
export const selectedByDefault = (kind: TransactionKind) => kind === 'expense' || kind === 'pending' || kind === 'unknown';

const yen = (n: number) => `¥${Math.round(n).toLocaleString('ja-JP')}`;
const danger = '#C2412D';

export function BatchReview({ rows, duplicateKeys, saving, onToggle, onToggleAll, onEdit, onSave, onDiscard }: {
  rows: BatchRow[]; duplicateKeys: Set<string>; saving: boolean;
  onToggle: (key: string) => void; onToggleAll: (selected: boolean) => void; onEdit: (key: string) => void; onSave: () => void; onDiscard: () => void;
}) {
  const selected = rows.filter((r) => r.selected);
  const total = selected.reduce((sum, r) => sum + (Number(r.draft.amount) || 0), 0);
  const allSelected = selected.length === rows.length;
  return <View style={s.root}>
    <View style={s.heading}>
      <View><Text style={s.title}>読み取り結果</Text><Text style={s.sub}>{rows.length}件 · タップで編集</Text></View>
      <Pressable accessibilityRole="button" onPress={() => onToggleAll(!allSelected)} hitSlop={8}><Text style={s.link}>{allSelected ? 'すべて解除' : 'すべて選択'}</Text></Pressable>
    </View>
    {rows.map((row) => {
      const ok = isSavable(row.draft);
      const duplicate = duplicateKeys.has(row.key);
      const notice = !ok ? '店舗名・金額を入力してください' : duplicate ? '保存済みの支出と重複の可能性' : row.kind !== 'expense' ? transactionLabels[row.kind] : '';
      return <View key={row.key} style={[s.row, !row.selected && s.rowOff]}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.selected }} accessibilityLabel={`${row.draft.storeName || '店舗名未入力'}を保存対象にする`} onPress={() => onToggle(row.key)} hitSlop={10} style={s.check}>
          <Ionicons name={row.selected ? 'checkbox' : 'square-outline'} size={26} color={row.selected ? '#2A3A34' : '#9AA8A1'} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${row.draft.storeName || '店舗名未入力'}を編集`} style={s.body} onPress={() => onEdit(row.key)}>
          <View style={s.line}>
            <Text style={[s.store, !row.draft.storeName && s.missing]} numberOfLines={1}>{row.draft.storeName || '店舗名未入力'}</Text>
            <Text style={[s.amount, !Number(row.draft.amount) && s.missing]}>{Number(row.draft.amount) ? yen(Number(row.draft.amount)) : '金額未入力'}</Text>
          </View>
          <View style={s.line}>
            <View style={s.meta}>
              {row.draft.dateGuessed && <Ionicons name="alert-circle" size={13} color={danger} />}
              <Text style={[s.date, row.draft.dateGuessed && { color: danger }]}>{row.draft.date}</Text>
              {tagsOf(row.draft).map((tag) => <Text key={tag} style={s.tag}>{tag}</Text>)}
            </View>
            <Ionicons name="chevron-forward" size={16} color="#9AA8A1" />
          </View>
          {notice ? <Text style={[s.notice, (!ok || duplicate) && { color: danger }]}>{notice}</Text> : null}
        </Pressable>
      </View>;
    })}
    <Pressable accessibilityRole="button" disabled={!selected.length || saving} onPress={onSave} style={[s.primary, (!selected.length || saving) && { opacity: 0.5 }]}>
      <Text style={s.primaryText}>{selected.length ? `選択した${selected.length}件を保存（${yen(total)}）` : '保存する項目を選択'}</Text>
    </Pressable>
    <Pressable onPress={onDiscard}><Text style={s.discard}>読み取り結果を破棄</Text></Pressable>
  </View>;
}

const s = StyleSheet.create({
  root: { gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontSize: 24, fontWeight: '900', color: '#1A2521' },
  sub: { fontSize: 12, color: '#6D7C75', marginTop: 3 },
  link: { color: '#E07A5F', fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E1E8E4', paddingLeft: 10 },
  rowOff: { opacity: 0.55 },
  check: { padding: 4 },
  body: { flex: 1, padding: 12, gap: 5 },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  store: { flex: 1, fontWeight: '900', fontSize: 15, color: '#1A2521' },
  amount: { fontWeight: '900', fontSize: 16, color: '#1A2521' },
  missing: { color: danger },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 },
  date: { fontSize: 12, color: '#6D7C75' },
  tag: { fontSize: 11, color: '#234438', backgroundColor: '#E8F0EC', paddingVertical: 1, paddingHorizontal: 7, borderRadius: 9, overflow: 'hidden' },
  notice: { fontSize: 12, color: '#B8502E' },
  primary: { backgroundColor: '#E07A5F', padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 6 },
  primaryText: { color: 'white', fontWeight: '900', fontSize: 15 },
  discard: { textAlign: 'center', color: '#6D7C75', marginTop: 10, fontWeight: '700' },
});
