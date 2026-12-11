import type { Expense, ExpenseDraft } from '../types/expense';
import { tagsOf } from './expenseHelpers';
import { categoryFromKeywords, findKnownMerchant, merchantKey } from './merchants';

export type CategorySource = 'history' | 'catalog' | 'keyword';

/** Same store → same key: chain name if known, otherwise the name without its branch suffix. */
export function storeKey(name: string): string {
  const known = findKnownMerchant([name]);
  if (known) return `chain:${known.name}`;
  // "かもめ食堂 本店" / "かもめ食堂 横浜店" → "かもめ食堂": drop a separate last word that names a branch.
  const words = name.normalize('NFKC').trim().split(/\s+/);
  if (words.length > 1 && /店$/.test(words[words.length - 1]!)) words.pop();
  return merchantKey(words.join(''));
}

/**
 * Suggests category tags for a store name, best source first:
 * 1. the tags you chose the last time you saved this store (learns your corrections),
 * 2. the built-in chain catalog, 3. generic words in the name (歯科, 食堂, ドラッグ …).
 */
export function suggestCategories(name: string, history: Expense[], categories: string[] = []): { tags: string[]; source: CategorySource } | undefined {
  if (!name.trim()) return undefined;
  const key = storeKey(name);
  const previous = [...history]
    .filter((e) => e.storeName && storeKey(e.storeName) === key)
    .sort((a, b) => (b.createdAt ?? Number(b.id)) - (a.createdAt ?? Number(a.id)))[0];
  if (previous) return { tags: tagsOf(previous), source: 'history' };
  const known = findKnownMerchant([name]);
  if (known && (!categories.length || categories.includes(known.category))) return { tags: [known.category], source: 'catalog' };
  const keyword = categoryFromKeywords(name);
  if (keyword && (!categories.length || categories.includes(keyword))) return { tags: [keyword], source: 'keyword' };
  return undefined;
}

/** Applies a suggestion unless the user already chose categories for this draft. */
export function withSuggestedCategories<T extends ExpenseDraft>(draft: T, history: Expense[], categories: string[] = [], onlyLearned = false): T {
  if (draft.categoryTouched) return draft;
  const suggestion = suggestCategories(draft.storeName, history, categories);
  if (!suggestion || (onlyLearned && suggestion.source !== 'history')) return draft;
  return { ...draft, categories: suggestion.tags, category: suggestion.tags[0]!, categorySource: suggestion.source };
}

export type PaymentSource = 'receipt' | 'history' | 'default';
const unset = (m?: string) => !m || m === '未設定';

/**
 * Payment method rules, in order:
 * 1. what the receipt or payment screen says (already in the draft from OCR),
 * 2. what you used the last time you saved this store (any branch),
 * 3. your default payment method from 設定.
 */
export function suggestPaymentMethod(draft: Pick<ExpenseDraft, 'storeName' | 'paymentMethod' | 'rawText'>, history: Expense[], defaultMethod?: string): { method: string; source: PaymentSource } | undefined {
  if (!unset(draft.paymentMethod) && draft.rawText) return { method: draft.paymentMethod, source: 'receipt' };
  if (draft.storeName.trim()) {
    const key = storeKey(draft.storeName);
    const previous = [...history]
      .filter((e) => e.storeName && !unset(e.paymentMethod) && storeKey(e.storeName) === key)
      .sort((a, b) => (b.createdAt ?? Number(b.id)) - (a.createdAt ?? Number(a.id)))[0];
    if (previous) return { method: previous.paymentMethod, source: 'history' };
  }
  if (!unset(defaultMethod)) return { method: defaultMethod!, source: 'default' };
  return undefined;
}

/** Applies the payment rules unless the user chose a method by hand. A method read from the receipt is kept. */
export function withSuggestedPayment<T extends ExpenseDraft>(draft: T, history: Expense[], defaultMethod?: string): T {
  if (draft.paymentTouched) return draft;
  const suggestion = suggestPaymentMethod(draft, history, defaultMethod);
  if (!suggestion) return draft.paymentSource ? { ...draft, paymentMethod: '未設定', paymentSource: undefined } : draft;
  return { ...draft, paymentMethod: suggestion.method, paymentSource: suggestion.source };
}
