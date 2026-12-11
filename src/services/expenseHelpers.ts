import type { Expense, ExpenseDraft } from '../types/expense';

/** Local calendar date as YYYY-MM-DD. */
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Parses YYYY-MM-DD as a local date (no UTC shift). */
export function parseLocalDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return localDate(date) === value ? date : undefined;
}

export function shiftDays(value: string, days: number): string {
  const base = parseLocalDate(value) ?? new Date();
  return localDate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + days));
}

/** Category tags of an expense; falls back to the single `category` field. */
export function tagsOf(e: Pick<ExpenseDraft, 'category' | 'categories'>): string[] {
  const tags = (e.categories ?? []).filter(Boolean);
  return tags.length ? [...new Set(tags)] : [e.category || 'その他'];
}

/** Adds or removes a tag. The last tag cannot be removed; `category` always mirrors the first tag. */
export function toggleTag<T extends ExpenseDraft>(draft: T, tag: string): T {
  const current = tagsOf(draft);
  const next = current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag];
  if (!next.length) return draft;
  return { ...draft, categories: next, category: next[0]!, categoryTouched: true, categorySource: undefined };
}

/**
 * Totals per category for the analysis views. An expense with several tags counts its full amount
 * under each tag, so category totals can add up to more than the month total.
 */
export function categoryTotals(expenses: Expense[], order: string[]) {
  const totals = new Map<string, number>();
  for (const e of expenses) for (const tag of tagsOf(e)) totals.set(tag, (totals.get(tag) ?? 0) + Number(e.amount));
  const names = [...order, ...[...totals.keys()].filter((name) => !order.includes(name))];
  return names.map((name) => ({ name, value: totals.get(name) ?? 0 })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
}

export const GUESSED_DATE_WARNING = '日付を読み取れませんでした。今日の日付を仮入力しています。';

/** OCR found no usable date: fill in today and flag it so the form can highlight the field. */
export function fillMissingDate<T extends ExpenseDraft>(draft: T, today = localDate()): T {
  if (parseLocalDate(draft.date)) return draft;
  const warnings = (draft.warnings ?? []).filter((w) => !/取引日を確認|日付を確認/.test(w));
  return { ...draft, date: today, dateGuessed: true, warnings: [...warnings, GUESSED_DATE_WARNING] };
}

export type WarningField = 'storeName' | 'date' | 'amount' | 'category' | 'general';

/** Which form field a parser warning belongs to, so it can be shown next to that field. */
export function warningField(warning: string): WarningField {
  if (/日付|取引日|年は推測/.test(warning)) return 'date';
  if (/店舗|店名/.test(warning)) return 'storeName';
  if (/金額|合計|円です|通貨|残高|支払金額/.test(warning)) return 'amount';
  if (/カテゴリ/.test(warning)) return 'category';
  return 'general';
}

export function warningsFor(draft: ExpenseDraft, field: WarningField): string[] {
  return (draft.warnings ?? []).filter((w) => warningField(w) === field);
}

/** True when the draft can be saved (a guessed date is allowed). */
export function isSavable(draft: ExpenseDraft): boolean {
  return Boolean(draft.storeName.trim() && parseLocalDate(draft.date) && Number.isFinite(Number(draft.amount)) && Number(draft.amount) > 0);
}

export const commonPaymentMethods = ['現金', 'クレジット', 'デビット', 'PayPay', 'PayPayカード', '楽天ペイ', 'd払い', 'au PAY', '交通系IC', 'iD', 'QUICPay', 'ゆうちょデビット'];

export type PickedAsset = { width: number; height: number; mimeType?: string | null; fileName?: string | null; uri: string };

/**
 * Guesses whether a picked image is an app screenshot or a photo of a paper receipt.
 * Screenshots are PNG files or have exactly the phone screen's proportions; camera photos are JPEG/HEIC 4:3.
 */
export function guessImageSource(asset: PickedAsset, screen: { width: number; height: number }): 'screenshot' | 'receipt' {
  const name = `${asset.fileName ?? ''} ${asset.uri}`;
  if (/screenshot|スクリーンショット|screen_shot/i.test(name)) return 'screenshot';
  if (/png/i.test(asset.mimeType ?? '') || /\.png(?:$|\?)/i.test(asset.fileName ?? asset.uri)) return 'screenshot';
  if (!asset.width || !asset.height || !screen.width || !screen.height) return 'receipt';
  const ratio = Math.max(asset.width, asset.height) / Math.min(asset.width, asset.height);
  const screenRatio = Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height);
  return Math.abs(ratio - screenRatio) / screenRatio < 0.02 ? 'screenshot' : 'receipt';
}
