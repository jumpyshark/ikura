import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ExpenseDraft } from '../types/expense';
import { transactionLabels, type TransactionKind } from '../services/payments';
import { isSavable, tagsOf } from '../services/expenseHelpers';
import { Button, ButtonRow, CategoryIcon, Divider, Surface } from '../ui/kit';
import { color, font, shortDate, space, text, yen } from '../ui/theme';

export type BatchRow = { key: string; draft: ExpenseDraft; kind: TransactionKind; imageUri: string; selected: boolean };

/** Purchases (and card payments still being confirmed) are ticked by default; top-ups, transfers, income and refunds are not. */
export const selectedByDefault = (kind: TransactionKind) => kind === 'expense' || kind === 'pending' || kind === 'unknown';

export function BatchReview({ rows, duplicateKeys, saving, onToggle, onToggleAll, onEdit, onSave, onDiscard }: {
  rows: BatchRow[]; duplicateKeys: Set<string>; saving: boolean;
  onToggle: (key: string) => void; onToggleAll: (selected: boolean) => void; onEdit: (key: string) => void; onSave: () => void; onDiscard: () => void;
}) {
  const selected = rows.filter((r) => r.selected);
  const total = selected.reduce((sum, r) => sum + (Number(r.draft.amount) || 0), 0);
  const allSelected = selected.length === rows.length;
  return <View style={{ gap: space.md }}>
    <View style={s.heading}>
      <View><Text style={text.title}>読み取り結果</Text><Text style={text.small}>{rows.length}件、タップで編集</Text></View>
      <Button size="sm" variant="quiet" icon={allSelected ? 'remove-circle-outline' : 'checkmark-done'} label={allSelected ? 'すべて解除' : 'すべて選択'} keepLabel onPress={() => onToggleAll(!allSelected)} />
    </View>
    <Surface>
      {rows.map((row, i) => {
        const ok = isSavable(row.draft);
        const duplicate = duplicateKeys.has(row.key);
        const notice = !ok ? '店舗名と金額を入力してください' : duplicate ? '保存済みの支出と重複しているかもしれません' : row.kind !== 'expense' ? transactionLabels[row.kind] : '';
        return <View key={row.key}>
          {i > 0 && <Divider inset={48} />}
          <View style={[s.row, !row.selected && { opacity: 0.5 }]}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: row.selected }} accessibilityLabel={`${row.draft.storeName || '店舗名未入力'}を保存する`} onPress={() => onToggle(row.key)} hitSlop={10} style={s.check}>
              <Ionicons name={row.selected ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={row.selected ? color.ikura : color.faint} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`${row.draft.storeName || '店舗名未入力'}を編集`} style={s.body} onPress={() => onEdit(row.key)}>
              <CategoryIcon name={tagsOf(row.draft)[0]!} size={30} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[s.store, !row.draft.storeName && s.missing]} numberOfLines={1}>{row.draft.storeName || '店舗名未入力'}</Text>
                <View style={s.meta}>
                  {row.draft.dateGuessed && <Ionicons name="alert-circle" size={13} color={color.danger} />}
                  <Text style={[text.small, row.draft.dateGuessed && { color: color.danger }]}>{shortDate(row.draft.date)}</Text>
                  {notice ? <Text style={[text.small, { color: !ok || duplicate ? color.danger : color.ikuraDeep }]} numberOfLines={1}>{notice}</Text> : null}
                </View>
              </View>
              <Text style={[s.amount, !Number(row.draft.amount) && s.missing]}>{Number(row.draft.amount) ? yen(Number(row.draft.amount)) : '未入力'}</Text>
            </Pressable>
          </View>
        </View>;
      })}
    </Surface>
    <ButtonRow>
      <Button variant="danger" icon="trash-outline" label="破棄" accessibilityLabel="読み取り結果を破棄" onPress={onDiscard} />
      <Button grow variant="primary" icon="checkmark" disabled={!selected.length || saving} onPress={onSave} keepLabel label={selected.length ? `${selected.length}件を保存（${yen(total)}）` : '保存する項目を選択'} />
    </ButtonRow>
  </View>;
}

const s = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.md },
  check: { paddingVertical: 4 },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md },
  store: { fontWeight: '700', fontSize: 15, color: color.ink },
  amount: { fontFamily: font.number, fontSize: 16, color: color.ink },
  missing: { color: color.danger },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
