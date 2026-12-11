// Web build: expenses live in browser storage instead of SQLite (expo-sqlite on web needs
// cross-origin isolation and a wasm worker). Same API as storage.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Expense } from '../types/expense';
import { tagsOf } from './expenseHelpers';

export { defaultSettings, loadSettings, saveSettings } from './settings';

const KEY = 'ikura.web.expenses.v1';
const read = async (): Promise<Expense[]> => { try { const raw = await AsyncStorage.getItem(KEY); return raw ? JSON.parse(raw) as Expense[] : []; } catch { return []; } };
const write = (items: Expense[]) => AsyncStorage.setItem(KEY, JSON.stringify(items));
const normalize = (e: Expense): Expense => { const tags = tagsOf(e); return { ...e, category: tags[0]!, categories: tags, createdAt: e.createdAt ?? (Number(e.id) || Date.now()), dateGuessed: undefined }; };

export async function loadExpenses(): Promise<Expense[]> {
  return (await read()).sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? 0) - (a.createdAt ?? 0));
}
export async function insertExpense(e: Expense, ignoreExisting = false): Promise<void> {
  const items = await read();
  if (items.some((x) => x.id === e.id)) { if (ignoreExisting) return; throw new Error('duplicate id'); }
  await write([...items, normalize(e)]);
}
export async function updateExpense(e: Expense): Promise<void> {
  await write((await read()).map((x) => x.id === e.id ? normalize({ ...e, createdAt: x.createdAt }) : x));
}
export async function deleteExpense(id: string): Promise<void> {
  await write((await read()).filter((x) => x.id !== id));
}
