import { useEffect, useRef } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useUiPrefs } from '../ui/prefs';

export type ToastMessage = { id: number; text: string; actionLabel?: string; onAction?: () => void };

/** Short confirmation that hides itself; replaces OK-only alerts. Optional action (e.g. 元に戻す). */
export function Toast({ toast, onHide }: { toast?: ToastMessage; onHide: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const { showButtonLabels } = useUiPrefs();
  useEffect(() => {
    if (!toast) return;
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    const timer = setTimeout(() => Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: true }).start(onHide), toast.onAction ? 5000 : 2500);
    return () => clearTimeout(timer);
  }, [toast?.id]);
  if (!toast) return null;
  return <Animated.View accessibilityLiveRegion="polite" style={[s.toast, { opacity }]}>
    <Text style={s.text}>{toast.text}</Text>
    {toast.onAction && <Pressable accessibilityRole="button" accessibilityLabel={toast.actionLabel ?? '元に戻す'} hitSlop={8} style={s.actionButton} onPress={() => { toast.onAction?.(); onHide(); }}><Ionicons name="arrow-undo" size={showButtonLabels ? 14 : 17} color="#FFB596" />{showButtonLabels && <Text style={s.action}>{toast.actionLabel ?? '元に戻す'}</Text>}</Pressable>}
  </Animated.View>;
}

const s = StyleSheet.create({
  toast: { position: 'absolute', left: 16, right: 16, bottom: 74, zIndex: 1000, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: '#1E1617', paddingVertical: 13, paddingHorizontal: 16, borderRadius: 14, elevation: 8, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  text: { color: 'white', fontWeight: '700', flexShrink: 1 },
  actionButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 32, minWidth: 32, paddingHorizontal: 8, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)' },
  action: { color: '#FFB596', fontWeight: '900', fontSize: 13 },
});
