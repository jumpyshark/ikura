import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DateField } from '../components/DateField';
import { withSuggestedCategories } from '../services/categorySuggest';
import { commonPaymentMethods, GUESSED_DATE_WARNING, isSavable, tagsOf, toggleTag, warningsFor } from '../services/expenseHelpers';
import { transactionLabels, type TransactionKind } from '../services/payments';
import type { Expense, ExpenseDraft } from '../types/expense';
import { Chip, Field, Flag, PrimaryButton, Surface, TextButton } from '../ui/kit';
import { color, font, radius, space, text, yen } from '../ui/theme';

const sourceHint = { history: '前回と同じカテゴリ', catalog: '店名から自動選択', keyword: '店名から自動選択' } as const;

export function EntryScreen({ draft, setDraft, imageUri, saving, editing, batchPosition, kind, categories, history, developerMode, chooseImage, submit, cancel, remove }: {
  draft: ExpenseDraft; setDraft: (d: ExpenseDraft) => void; imageUri?: string; saving: boolean; editing: boolean;
  batchPosition?: { index: number; total: number }; kind: TransactionKind; categories: string[]; history: Expense[]; developerMode: boolean;
  chooseImage: (camera: boolean) => void; submit: () => void; cancel: () => void; remove?: () => void;
}) {
  const set = (key: keyof ExpenseDraft, value: string) => setDraft({ ...draft, [key]: value });
  const [showMore, setShowMore] = useState(false);
  const [showDump, setShowDump] = useState(false);
  const [attempted, setAttempted] = useState(false);
  // Blank manual entries stay calm; missing fields turn red after a save attempt or on scanned results.
  const showRequired = attempted || Boolean(draft.rawText);
  const save = () => { if (!batchPosition && !isSavable(draft)) { setAttempted(true); return; } submit(); };
  const tags = tagsOf(draft);
  const allTags = [...new Set([...categories, ...tags])];
  const amountNotes = warningsFor(draft, 'amount');
  const amountFlag = !draft.amount.trim() ? (showRequired ? '入力が必要です' : '') : (draft.fieldConfidence && draft.fieldConfidence.amount < 0.6) || amountNotes.length ? '要確認' : '';
  const general = warningsFor(draft, 'general').filter((w) => !w.startsWith('取引種別'));
  const payments = [...new Set([...(draft.paymentMethod && draft.paymentMethod !== '未設定' ? [draft.paymentMethod] : []), ...commonPaymentMethods])];
  const title = batchPosition ? '読み取り結果を編集' : editing ? '支出を編集' : imageUri ? '内容を確認' : '手入力';

  return <View style={{ gap: space.md }}>
    <View style={s.heading}>
      <Text style={text.title}>{title}</Text>
      {batchPosition && <Text style={text.small}>{batchPosition.index}／{batchPosition.total}件目</Text>}
      {!editing && !imageUri && !batchPosition && Platform.OS !== 'web' && <View style={s.scanRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="写真を撮る" onPress={() => chooseImage(true)} style={s.scanButton}><Ionicons name="camera-outline" size={18} color={color.ink} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="画像を選択" onPress={() => chooseImage(false)} style={s.scanButton}><Ionicons name="images-outline" size={18} color={color.ink} /></Pressable>
      </View>}
    </View>

    {imageUri && <Surface style={s.imageCard}>
      <Image source={{ uri: imageUri }} style={s.thumb} resizeMode="cover" />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={text.small}>読み取った画像</Text>
        {!editing && <Pressable accessibilityRole="button" onPress={() => chooseImage(true)} style={s.adjust}><Ionicons name="crop" size={14} color={color.inkSoft} /><Text style={s.adjustText}>画像を調整・撮り直す</Text></Pressable>}
      </View>
    </Surface>}

    <Surface style={s.form}>
      {kind !== 'expense' && draft.rawText ? <View style={s.banner}><Ionicons name="information-circle" size={16} color={color.ikuraDeep} /><Text style={s.bannerText}>{transactionLabels[kind]}の可能性があります。支出として保存するか確認してください。</Text></View> : null}
      {general.map((w) => <Text key={w} style={s.general}>{w}</Text>)}

      <View style={s.labelRow}><Text style={text.label}>金額</Text>{amountFlag ? <Flag text={amountFlag} /> : null}</View>
      <View style={[s.amountBox, amountFlag ? s.amountFlagged : null]}>
        <Text style={s.amountYen}>¥</Text>
        <TextInput accessibilityLabel="金額" style={s.amountInput} value={draft.amount} placeholder="0" placeholderTextColor={color.faint} keyboardType="numeric"
          onChangeText={(v) => setDraft({ ...draft, amount: v.replace(/[^\d]/g, ''), warnings: (draft.warnings ?? []).filter((w) => !/金額を特定|合計金額を確認|最も可能性の高い金額/.test(w)) })} />
      </View>
      {amountNotes.map((n) => <Text key={n} style={s.note}>{n}</Text>)}
      {draft.amountCandidates && draft.amountCandidates.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.candidates}>
        <Text style={[text.small, { alignSelf: 'center' }]}>候補</Text>
        {draft.amountCandidates.map((a) => <Chip small key={a} label={yen(Number(a))} active={draft.amount === a} onPress={() => set('amount', a)} />)}
      </ScrollView>}

      <View style={{ height: space.md }} />
      <Field label="店舗名" value={draft.storeName} required={showRequired} notes={warningsFor(draft, 'storeName')} placeholder="例：セブン-イレブン"
        onChange={(v) => setDraft(withSuggestedCategories({ ...draft, storeName: v }, history, categories))} />

      <DateField value={draft.date} guessed={Boolean(draft.dateGuessed)} notes={warningsFor(draft, 'date')}
        onChange={(v) => setDraft({ ...draft, date: v, dateGuessed: false, warnings: (draft.warnings ?? []).filter((w) => w !== GUESSED_DATE_WARNING && !/取引日を確認|日付を確認/.test(w)) })} />

      <View style={s.labelRow}>
        <Text style={text.label}>カテゴリ</Text>
        <Text style={[text.small, draft.categorySource && { color: color.ok, fontWeight: '700' }]}>{draft.categorySource ? sourceHint[draft.categorySource] : '複数選択できます'}</Text>
      </View>
      <View style={s.wrap}>
        {allTags.map((c) => <Chip category key={c} label={c} active={tags.includes(c)} onPress={() => setDraft(toggleTag(draft, c))} />)}
      </View>

      <Pressable accessibilityRole="button" style={s.more} onPress={() => setShowMore(!showMore)}>
        <Ionicons name="wallet-outline" size={17} color={color.inkSoft} />
        <Text style={s.moreText} numberOfLines={1}>{draft.paymentMethod && draft.paymentMethod !== '未設定' ? draft.paymentMethod : '支払方法'}{draft.note ? `、${draft.note}` : '・メモ'}</Text>
        <Ionicons name={showMore ? 'chevron-up' : 'chevron-down'} size={16} color={color.muted} />
      </Pressable>
      {showMore && <View style={{ paddingTop: space.md }}>
        <Text style={[text.label, { marginBottom: 6 }]}>支払方法</Text>
        <View style={[s.wrap, { marginBottom: space.md }]}>
          {payments.map((p) => <Chip small key={p} label={p} active={draft.paymentMethod === p} onPress={() => set('paymentMethod', draft.paymentMethod === p ? '未設定' : p)} />)}
        </View>
        <Field label="その他の支払方法" value={payments.includes(draft.paymentMethod) || draft.paymentMethod === '未設定' ? '' : draft.paymentMethod} onChange={(v) => set('paymentMethod', v || '未設定')} />
        <Field label="メモ" value={draft.note} onChange={(v) => set('note', v)} />
        <Text style={[text.label, { marginBottom: 6 }]}>画像の種類</Text>
        <View style={s.wrap}>
          <Chip small label="紙レシート" active={draft.sourceType === 'receipt'} onPress={() => setDraft({ ...draft, sourceType: 'receipt' })} />
          <Chip small label="決済画面" active={draft.sourceType === 'payment_screenshot'} onPress={() => setDraft({ ...draft, sourceType: 'payment_screenshot' })} />
        </View>
      </View>}

      <View style={{ height: space.lg }} />
      <PrimaryButton label={batchPosition ? '一覧に反映' : editing ? '変更を保存' : '保存'} icon="checkmark" disabled={saving} onPress={save} />
      <TextButton label={batchPosition ? '変更せずに一覧へ戻る' : editing ? 'キャンセル' : '入力をやめる'} onPress={cancel} />
      {editing && remove && <TextButton danger label="この支出を削除" onPress={remove} />}
    </Surface>

    {developerMode && <Surface style={{ padding: space.md }}>
      <Pressable onPress={() => setShowDump(!showDump)}><Text style={text.label}>OCRデバッグ情報 {showDump ? '▲' : '▼'}</Text></Pressable>
      {showDump && <View style={{ gap: 4, marginTop: 8 }}>
        <Text style={text.small}>信頼度 {Math.round((draft.confidence ?? 0) * 100)}%、種別 {draft.sourceType}、取引 {kind}</Text>
        {draft.amountCandidates?.length ? <Text style={text.small}>金額候補 {draft.amountCandidates.join(', ')}</Text> : null}
        <ScrollView style={s.dump} nestedScrollEnabled><Text style={s.dumpText}>{draft.rawText || '(テキストなし)'}</Text></ScrollView>
      </View>}
    </Surface>}
  </View>;
}

const s = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2 },
  scanRow: { flexDirection: 'row', gap: 8, marginLeft: 'auto' },
  scanButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: color.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, alignItems: 'center', justifyContent: 'center' },
  imageCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.sm },
  thumb: { width: 56, height: 72, borderRadius: radius.sm, backgroundColor: color.sunken },
  adjust: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: color.sunken, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 10 },
  adjustText: { fontSize: 12, fontWeight: '700', color: color.inkSoft },
  form: { padding: space.lg },
  banner: { flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: color.ikuraSoft, borderRadius: radius.sm, padding: 10, marginBottom: space.md },
  bannerText: { flex: 1, fontSize: 12, fontWeight: '700', color: color.ikuraDeep, lineHeight: 17 },
  general: { fontSize: 12, color: color.inkSoft, lineHeight: 17, marginBottom: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  amountBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.sunken, borderRadius: radius.md, paddingHorizontal: 14, borderWidth: 1.5, borderColor: 'transparent' },
  amountFlagged: { borderColor: color.danger, backgroundColor: color.dangerSoft },
  amountYen: { fontFamily: font.number, fontSize: 24, color: color.muted, marginRight: 4 },
  amountInput: { flex: 1, minWidth: 0, fontFamily: font.displayHeavy, fontSize: 34, color: color.ink, paddingVertical: 8 },
  note: { color: color.danger, fontSize: 12, lineHeight: 17, marginTop: 6 },
  candidates: { gap: 6, paddingTop: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: space.lg, paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: color.sunken },
  moreText: { flex: 1, fontSize: 14, fontWeight: '600', color: color.inkSoft },
  dump: { maxHeight: 160, backgroundColor: color.sunken, borderRadius: 8, padding: 8 },
  dumpText: { fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 11, color: color.ink, lineHeight: 16 },
});
