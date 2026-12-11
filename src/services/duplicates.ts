import type { Expense, ExpenseDraft } from '../types/expense';
import { storeKey } from './categorySuggest';

const day = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + 'T00:00:00Z') : NaN;
const DAY = 86_400_000;
/** Same store: same chain, or same name ignoring the branch, case, spaces and 株式会社. */
const sameStore = (a: string, b: string) => {
  const clean = (s: string) => s.replace(/株式会社|有限会社|\(株\)|（株）/g, '');
  return Boolean(a.trim() && b.trim() && storeKey(clean(a)) === storeKey(clean(b)));
};

export type DuplicateMatch = { item: Expense; level: 'strong' | 'weak'; reason: string };

/** Save-time check: same date, same store (chain-aware) and same amount. */
export function findDuplicates(draft: ExpenseDraft, saved: Expense[], editingId?: string): DuplicateMatch[] {
  if (!draft.amount || !Number.isFinite(day(draft.date))) return [];
  return saved.flatMap((item) => {
    if (item.id === editingId || Number(item.amount) !== Number(draft.amount) || item.date !== draft.date) return [];
    return sameStore(draft.storeName, item.storeName) ? [{ item, level: 'strong' as const, reason: '同じ日付・店舗・金額' }] : [];
  });
}

/**
 * Scan-time check for "have I already logged this?": same amount and either the same store within
 * ±3 days (receipt vs card statement dates often differ) or the same day at a store that was read differently.
 * A guessed date only counts for same-store matches.
 */
export function findSimilar(draft: ExpenseDraft, saved: Expense[]): DuplicateMatch[] {
  const amount = Number(draft.amount);
  const when = day(draft.date);
  if (!amount || !Number.isFinite(when)) return [];
  return saved.flatMap((item): DuplicateMatch[] => {
    if (Number(item.amount) !== amount) return [];
    const gap = Math.abs(day(item.date) - when) / DAY;
    const store = sameStore(draft.storeName, item.storeName);
    if (store && gap === 0) return [{ item, level: 'strong', reason: '同じ日付・店舗・金額' }];
    if (store && gap <= 3) return [{ item, level: 'weak', reason: `同じ店舗・金額（${gap}日違い）` }];
    if (!draft.dateGuessed && gap === 0) return [{ item, level: 'weak', reason: '同じ日付・金額' }];
    return [];
  }).sort((a, b) => (a.level === b.level ? 0 : a.level === 'strong' ? -1 : 1));
}
