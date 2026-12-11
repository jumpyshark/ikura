import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import type { AppSettings } from '../types/expense';
import { CategoryIcon, Divider, SectionHeader, Surface } from '../ui/kit';
import { color, font, radius, space, text } from '../ui/theme';

export function SettingsScreen({ settings, update, version }: { settings: AppSettings; update: (s: AppSettings) => void; version: string }) {
  const [budget, setBudget] = useState(String(settings.monthlyBudget));
  const [newCategory, setNewCategory] = useState('');
  const budgetChanged = budget !== String(settings.monthlyBudget);
  const saveBudget = () => { const n = Number(budget.replace(/[,，¥]/g, '')); if (Number.isFinite(n) && n >= 0) update({ ...settings, monthlyBudget: n }); else Alert.alert('予算は0以上の数字で入力してください'); };
  const add = () => { const c = newCategory.trim(); if (c && !settings.categories.includes(c)) { update({ ...settings, categories: [...settings.categories, c] }); setNewCategory(''); } };
  const removeCategory = (c: string) => Alert.alert(`「${c}」を削除しますか？`, '保存済みの支出のカテゴリはそのまま残ります。', [{ text: '戻る', style: 'cancel' }, { text: '削除', style: 'destructive', onPress: () => update({ ...settings, categories: settings.categories.filter((x) => x !== c) }) }]);

  return <>
    <SectionHeader title="月の予算" />
    <Surface style={s.budget}>
      <Text style={s.yen}>¥</Text>
      <TextInput accessibilityLabel="月の予算" style={s.budgetInput} value={budget} onChangeText={setBudget} keyboardType="numeric" onSubmitEditing={saveBudget} />
      <Pressable accessibilityRole="button" disabled={!budgetChanged} onPress={saveBudget} style={[s.saveBudget, !budgetChanged && { opacity: 0.35 }]}><Text style={s.saveBudgetText}>保存</Text></Pressable>
    </Surface>
    <Text style={s.help}>ホームの粒は、予算の5%ずつを表しています。</Text>

    <SectionHeader title="カテゴリ" />
    <Surface>
      {settings.categories.map((c, i) => <View key={c}>
        {i > 0 && <Divider inset={56} />}
        <View style={s.row}>
          <CategoryIcon name={c} size={30} />
          <Text style={s.rowText}>{c}</Text>
          {c !== 'その他' && <Pressable accessibilityRole="button" accessibilityLabel={`${c}を削除`} hitSlop={10} onPress={() => removeCategory(c)}><Ionicons name="remove-circle-outline" size={22} color={color.faint} /></Pressable>}
        </View>
      </View>)}
      <Divider />
      <View style={s.row}>
        <View style={s.addIcon}><Ionicons name="add" size={18} color={color.muted} /></View>
        <TextInput style={s.addInput} placeholder="カテゴリを追加" placeholderTextColor={color.faint} value={newCategory} onChangeText={setNewCategory} onSubmitEditing={add} returnKeyType="done" accessibilityLabel="新しいカテゴリ名" />
        {newCategory.trim() ? <Pressable accessibilityRole="button" onPress={add} hitSlop={8}><Text style={s.addButton}>追加</Text></Pressable> : null}
      </View>
    </Surface>

    <SectionHeader title="読み取り" />
    <Surface>
      <ToggleRow icon="sparkles-outline" title="AI補助（低信頼度のときだけ）" help="有効にしても、保存前に必ず確認します。サーバーURLの設定が必要です。" value={settings.aiFallbackEnabled} onChange={(v) => update({ ...settings, aiFallbackEnabled: v })} />
      <Divider inset={56} />
      <ToggleRow icon="code-slash-outline" title="OCRデバッグ情報を表示" help="入力画面に、読み取った文字と信頼度を表示します。" value={Boolean(settings.developerMode)} onChange={(v) => update({ ...settings, developerMode: v })} />
    </Surface>

    <View style={s.about}><Text style={s.brand}>ikura</Text><Text style={text.small}>バージョン {version}</Text></View>
  </>;
}

function ToggleRow({ icon, title, help, value, onChange }: { icon: 'sparkles-outline' | 'code-slash-outline'; title: string; help: string; value: boolean; onChange: (v: boolean) => void }) {
  return <View style={s.row}>
    <View style={s.addIcon}><Ionicons name={icon} size={17} color={color.inkSoft} /></View>
    <View style={{ flex: 1, gap: 2 }}><Text style={s.rowText}>{title}</Text><Text style={text.small}>{help}</Text></View>
    <Switch value={value} onValueChange={onChange} trackColor={{ false: '#DAD8D4', true: color.ikura }} thumbColor="#FFFFFF" />
  </View>;
}

const s = StyleSheet.create({
  budget: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, paddingRight: 6, height: 56 },
  yen: { fontFamily: font.number, fontSize: 20, color: color.muted, marginRight: 6 },
  budgetInput: { flex: 1, fontFamily: font.number, fontSize: 22, color: color.ink, height: '100%' },
  saveBudget: { backgroundColor: color.ink, borderRadius: radius.sm, paddingVertical: 9, paddingHorizontal: 14 },
  saveBudgetText: { color: 'white', fontWeight: '800' },
  help: { ...text.small, marginTop: 6, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 11, paddingHorizontal: space.md, minHeight: 52 },
  rowText: { flex: 1, fontSize: 15, fontWeight: '600', color: color.ink },
  addIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: color.sunken, alignItems: 'center', justifyContent: 'center' },
  addInput: { flex: 1, fontSize: 15, color: color.ink, paddingVertical: 4 },
  addButton: { color: color.ikura, fontWeight: '800' },
  about: { alignItems: 'center', marginTop: space.xxl, gap: 2 },
  brand: { fontFamily: font.displayHeavy, fontSize: 22, color: color.faint, letterSpacing: -0.5 },
});
