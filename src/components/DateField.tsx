import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { localDate, parseLocalDate, shiftDays } from '../services/expenseHelpers';

const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
const danger = '#C2412D';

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
        <Ionicons name={attention ? 'alert-circle' : 'calendar-outline'} size={20} color={attention ? danger : '#4A5B53'} />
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
          <Pressable onPress={() => setOpen(false)} hitSlop={10}><Text style={s.sheetCancel}>キャンセル</Text></Pressable>
          <Text style={s.sheetTitle}>日付を選択</Text>
          <Pressable onPress={() => { onChange(localDate(pending)); setOpen(false); }} hitSlop={10}><Text style={s.sheetDone}>完了</Text></Pressable>
        </View>
        <DateTimePicker value={pending} mode="date" display="inline" locale="ja-JP" themeVariant="light" accentColor="#E07A5F" onChange={(_, date) => { if (date) setPending(date); }} />
      </View>
    </Modal>}
  </View>;
}

const s = StyleSheet.create({
  field: { marginBottom: 12 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontSize: 13, fontWeight: '800', color: '#6D7C75' },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  flagText: { color: danger, fontSize: 12, fontWeight: '800' },
  box: { borderWidth: 1, borderColor: '#E1E8E4', backgroundColor: '#F2F5F3', borderRadius: 12, padding: 13, fontSize: 16, color: '#1A2521' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { fontSize: 16, color: '#1A2521', fontWeight: '600' },
  attention: { borderColor: danger, borderWidth: 2, backgroundColor: '#FDF0EE' },
  chips: { flexDirection: 'row', gap: 6, marginTop: 8 },
  chip: { borderWidth: 1, borderColor: '#D2DCD6', backgroundColor: '#FFFFFF', paddingVertical: 5, paddingHorizontal: 11, borderRadius: 14 },
  chipActive: { backgroundColor: '#2A3A34', borderColor: '#2A3A34' },
  chipText: { color: '#4A5B53', fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: '#FFFFFF' },
  note: { color: danger, fontSize: 12, lineHeight: 17, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.3)' },
  sheet: { backgroundColor: '#FFFFFF', paddingBottom: 30, borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  sheetBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E1E8E4' },
  sheetTitle: { fontWeight: '800', color: '#1A2521' },
  sheetCancel: { color: '#6D7C75', fontWeight: '700' },
  sheetDone: { color: '#E07A5F', fontWeight: '900' },
});
