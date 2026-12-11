import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { localDate, parseLocalDate, shiftDays } from '../services/expenseHelpers';
import { color, radius } from '../ui/theme';
import { Button } from '../ui/kit';

const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
const danger = color.danger;

function label(value: string): string {
  const date = parseLocalDate(value);
  return date ? `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日（${weekdays[date.getDay()]}）` : '日付を選択';
}

/**
 * Date input with the native calendar (iOS inline sheet / Android dialog) plus 今日・昨日・一昨日 shortcuts.
 * `guessed` draws a red outline and "!" until the user picks a date.
 */
export function DateField({ value, onChange, guessed = false, notes = [] }: { value: string; onChange: (value: string) => void; guessed?: boolean; notes?: string[] }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Date>(new Date());
  const today = localDate();
  const current = parseLocalDate(value) ?? new Date();
  const attention = guessed || !parseLocalDate(value);

  const openPicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        onChange: (event: DateTimePickerEvent, date?: Date) => { if (event.type === 'set' && date) onChange(localDate(date)); },
      });
    } else {
      setPending(current);
      setOpen(true);
    }
  };

  return <View style={s.field}>
    <View style={s.labelRow}>
      <Text style={s.label}>日付</Text>
      {attention && <View style={s.flag}><Ionicons name="alert-circle" size={14} color={danger} /><Text style={s.flagText}>{guessed ? '要確認' : '入力が必要です'}</Text></View>}
    </View>
    {Platform.OS === 'web'
      ? <TextInput accessibilityLabel="日付" style={[s.box, attention && s.attention]} value={value} onChangeText={onChange} placeholder="2026-12-11" />
      : <Pressable accessibilityRole="button" accessibilityLabel={`日付 ${label(value)}${guessed ? '、要確認' : ''}`} onPress={openPicker} style={[s.box, s.row, attention && s.attention]}>
        <Text style={s.value}>{label(value)}</Text>
        <Ionicons name={attention ? 'alert-circle' : 'calendar-outline'} size={20} color={attention ? danger : color.inkSoft} />
      </Pressable>}
    <View style={s.chips}>
      {([['今日', 0], ['昨日', -1], ['一昨日', -2]] as const).map(([text, days]) => {
        const day = shiftDays(today, days);
        const active = value === day && !guessed;
        return <Pressable key={text} accessibilityRole="button" onPress={() => onChange(day)} style={[s.chip, active && s.chipActive]}><Text style={[s.chipText, active && s.chipTextActive]}>{text}</Text></Pressable>;
      })}
    </View>
    {notes.map((note) => <Text key={note} style={s.note}>{note}</Text>)}
    {Platform.OS === 'ios' && <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <Pressable style={s.backdrop} onPress={() => setOpen(false)} />
      <View style={s.sheet}>
        <View style={s.sheetBar}>
          <Button size="sm" icon="close" label="キャンセル" onPress={() => setOpen(false)} />
          <Text style={s.sheetTitle}>日付を選択</Text>
          <Button size="sm" variant="primary" icon="checkmark" label="決定" onPress={() => { onChange(localDate(pending)); setOpen(false); }} />
        </View>
        <DateTimePicker value={pending} mode="date" display="inline" locale="ja-JP" themeVariant="light" accentColor={color.ikura} onChange={(_, date) => { if (date) setPending(date); }} />
      </View>
    </Modal>}
  </View>;
}

const s = StyleSheet.create({
  field: { marginBottom: 12 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '700', color: color.muted },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  flagText: { color: danger, fontSize: 12, fontWeight: '800' },
  box: { backgroundColor: color.sunken, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 14, fontSize: 16, color: color.ink, borderWidth: 1.5, borderColor: 'transparent' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontSize: 16, color: color.ink, fontWeight: '600' },
  attention: { borderColor: danger, backgroundColor: color.dangerSoft },
  chips: { flexDirection: 'row', gap: 6, marginTop: 8 },
  chip: { borderWidth: 1, borderColor: color.line, backgroundColor: color.surface, paddingVertical: 5, paddingHorizontal: 11, borderRadius: radius.pill },
  chipActive: { backgroundColor: color.ink, borderColor: color.ink },
  chipText: { color: color.inkSoft, fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
  note: { color: danger, fontSize: 12, lineHeight: 17, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(30,22,23,.35)' },
  sheet: { backgroundColor: color.surface, paddingBottom: 30, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  sheetBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  sheetTitle: { fontWeight: '800', color: color.ink },
  sheetCancel: { color: color.muted, fontWeight: '700' },
  sheetDone: { color: color.ikura, fontWeight: '900' },
});
