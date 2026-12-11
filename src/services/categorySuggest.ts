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
