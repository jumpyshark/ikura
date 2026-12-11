import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { commonPaymentMethods } from '../services/expenseHelpers';
import type { AppSettings } from '../types/expense';
import { Button, CategoryIcon, Chip, Divider, SectionHeader, Surface } from '../ui/kit';
import { color, font, space, text } from '../ui/theme';

export function SettingsScreen({ settings, update, version }: { settings: AppSettings; update: (s: AppSettings) => void; version: string }) {
  const [budget, setBudget] = useState(String(settings.monthlyBudget));
  const [newCategory, setNewCategory] = useState('');
  const budgetChanged = budget !== String(settings.monthlyBudget);
  const saveBudget = () => { const n = Number(budget.replace(/[,，¥]/g, '')); if (Number.isFinite(n) && n >= 0) update({ ...settings, monthlyBudget: n }); else Alert.alert('予算は0以上の数字で入力してください'); };
  const add = () => { const c = newCategory.trim(); if (c && !settings.categories.includes(c)) { update({ ...settings, categories: [...settings.categories, c] }); setNewCategory(''); } };
  const removeCategory = (c: string) => Alert.alert(`「${c}」を削除しますか？`, '保存済みの支出のカテゴリはそのまま残ります。', [{ text: '戻る', style: 'cancel' }, { text: '削除', style: 'destructive', onPress: () => update({ ...settings, categories: settings.categories.filter((x) => x !== c) }) }]);
  const defaultPayment = settings.defaultPaymentMethod;

  return <>
    <SectionHeader title="月の予算" />
    <Surface style={s.budget}>
      <Text style={s.yen}>¥</Text>
      <TextInput accessibilityLabel="月の予算" style={s.budgetInput} value={budget} onChangeText={setBudget} keyboardType="numeric" onSubmitEditing={saveBudget} />
      <Button size="sm" variant="primary" icon="checkmark" label="保存" disabled={!budgetChanged} onPress={saveBudget} />
    </Surface>
    <Text style={s.help}>ホームの粒は、予算の5%ずつを表しています。</Text>

    <SectionHeader title="支払方法" />
    <Surface style={{ padding: space.md, gap: space.sm }}>
      <Text style={text.label}>いつもの支払方法</Text>
      <View style={s.wrap}>
        <Chip small label="なし" active={!defaultPayment} onPress={() => update({ ...settings, defaultPaymentMethod: undefined })} />
        {commonPaymentMethods.map((m) => <Chip small key={m} label={m} active={defaultPayment === m} onPress={() => update({ ...settings, defaultPaymentMethod: m })} />)}
      </View>
      <View style={s.rules}>
        <Text style={s.ruleTitle}>支払方法は次の順に自動で選ばれます</Text>
        <Rule n={1} text="レシート・決済画面に書かれた支払方法（お預り・お釣りがあれば現金）" />
        <Rule n={2} text="同じお店で前回使った支払方法" />
        <Rule n={3} text={`いつもの支払方法${defaultPayment ? `（${defaultPayment}）` : '（未設定）'}`} />
        <Text style={text.small}>自分で選んだ支払方法は上書きしません。</Text>
      </View>
    </Surface>

    <SectionHeader title="カテゴリ" />
    <Surface>
      {settings.categories.map((c, i) => <View key={c}>
        {i > 0 && <Divider inset={56} />}
        <View style={s.row}>
          <CategoryIcon name={c} size={30} />
          <Text style={s.rowText}>{c}</Text>
          {c !== 'その他' && <Button size="sm" variant="quiet" icon="trash-outline" label="削除" accessibilityLabel={`${c}を削除`} onPress={() => removeCategory(c)} />}
        </View>
      </View>)}
      <Divider />
      <View style={s.row}>
        <View style={s.addIcon}><Ionicons name="pricetag-outline" size={16} color={color.muted} /></View>
        <TextInput style={s.addInput} placeholder="新しいカテゴリ名" placeholderTextColor={color.faint} value={newCategory} onChangeText={setNewCategory} onSubmitEditing={add} returnKeyType="done" accessibilityLabel="新しいカテゴリ名" />
        <Button size="sm" icon="add" label="追加" disabled={!newCategory.trim()} onPress={add} />
      </View>
    </Surface>

    <SectionHeader title="表示" />
    <Surface>
      <ToggleRow icon="text-outline" title="ボタンに文字を表示" help="オフのときは、撮影・保存・やめる などをアイコンだけで表示します。" value={Boolean(settings.showButtonLabels)} onChange={(v) => update({ ...settings, showButtonLabels: v })} />
    </Surface>

    <SectionHeader title="開発者向け" />
    <Surface>
      <ToggleRow icon="code-slash-outline" title="OCRデバッグ情報を表示" help="入力画面に、読み取った文字と信頼度を表示します。" value={Boolean(settings.developerMode)} onChange={(v) => update({ ...settings, developerMode: v })} />
    </Surface>

    <View style={s.about}><Text style={s.brand}>ikura</Text><Text style={text.small}>バージョン {version}</Text></View>
  </>;
}

function ToggleRow({ icon, title, help, value, onChange }: { icon: 'text-outline' | 'code-slash-outline'; title: string; help: string; value: boolean; onChange: (v: boolean) => void }) {
  return <View style={s.row}>
    <View style={s.addIcon}><Ionicons name={icon} size={16} color={color.inkSoft} /></View>
    <View style={{ flex: 1, gap: 2 }}><Text style={s.rowText}>{title}</Text><Text style={text.small}>{help}</Text></View>
    <Switch accessibilityLabel={title} value={value} onValueChange={onChange} trackColor={{ false: '#DAD8D4', true: color.ikura }} thumbColor="#FFFFFF" />
  </View>;
}

function Rule({ n, text: body }: { n: number; text: string }) {
  return <View style={s.rule}><Text style={s.ruleNo}>{n}</Text><Text style={s.ruleText}>{body}</Text></View>;
}

const s = StyleSheet.create({
  budget: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, paddingRight: 8, height: 54 },
  yen: { fontFamily: font.number, fontSize: 20, color: color.muted, marginRight: 6 },
  budgetInput: { flex: 1, minWidth: 0, fontFamily: font.number, fontSize: 22, color: color.ink, height: '100%' },
  help: { ...text.small, marginTop: 6, paddingHorizontal: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rules: { backgroundColor: color.sunken, borderRadius: 12, padding: space.md, gap: 6, marginTop: 4 },
  ruleTitle: { fontSize: 12, fontWeight: '800', color: color.inkSoft },
  rule: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  ruleNo: { fontFamily: font.number, fontSize: 12, color: color.ikura, width: 12 },
  ruleText: { flex: 1, fontSize: 12, color: color.inkSoft, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 9, paddingHorizontal: space.md, minHeight: 52 },
  rowText: { flex: 1, fontSize: 15, fontWeight: '600', color: color.ink },
  addIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' },
  addInput: { flex: 1, minWidth: 0, fontSize: 15, color: color.ink, paddingVertical: 4 },
  about: { alignItems: 'center', marginTop: space.xxl, gap: 2 },
  brand: { fontFamily: font.displayHeavy, fontSize: 22, color: color.faint, letterSpacing: -0.5 },
});
