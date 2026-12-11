import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppSettings } from '../types/expense';

const SETTINGS_KEY = 'receiptlog.settings.v1';
export const defaultSettings: AppSettings = { monthlyBudget: 50000, categories: ['食費', '日用品', '交通費', '娯楽', '医療', 'その他'], aiFallbackEnabled: false };

export async function loadSettings(): Promise<AppSettings> { const value=await AsyncStorage.getItem(SETTINGS_KEY); return value?{...defaultSettings,...JSON.parse(value) as AppSettings}:defaultSettings; }
export async function saveSettings(settings: AppSettings): Promise<void> { await AsyncStorage.setItem(SETTINGS_KEY,JSON.stringify(settings)); }
