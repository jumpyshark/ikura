import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryTotals, fillMissingDate, guessImageSource, isSavable, shiftDays, tagsOf, toggleTag, warningField, GUESSED_DATE_WARNING } from '../src/services/expenseHelpers';
import type { Expense, ExpenseDraft } from '../src/types/expense';

const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({ storeName: '吉野家', date: '2026-12-07', amount: '523', category: '食費', paymentMethod: 'PayPay', note: '', sourceType: 'payment_screenshot', confidence: 0.8, rawText: '', ...over });

test('missing date becomes today, flagged, with one clear warning', () => {
  const d = fillMissingDate(draft({ date: '', warnings: ['取引日を確認してください。年は推測していません。', '支払金額を特定できません。'] }), '2026-12-11');
  assert.equal(d.date, '2026-12-11');
  assert.equal(d.dateGuessed, true);
  assert.deepEqual(d.warnings, ['支払金額を特定できません。', GUESSED_DATE_WARNING]);
  assert.ok(isSavable(d), 'a guessed date can still be saved');
  const kept = fillMissingDate(draft(), '2026-12-11');
  assert.equal(kept.date, '2026-12-07');
  assert.equal(kept.dateGuessed, undefined);
});

test('invalid dates are treated as missing', () => {
  assert.equal(fillMissingDate(draft({ date: '2026-02-30' }), '2026-12-11').date, '2026-12-11');
});

test('date shortcuts shift local days across month ends', () => {
  assert.equal(shiftDays('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftDays('2026-03-01', -2), '2026-02-27');
});

test('category tags toggle and keep category in sync', () => {
  let d = draft();
  assert.deepEqual(tagsOf(d), ['食費']);
  d = toggleTag(d, '日用品');
  assert.deepEqual(d.categories, ['食費', '日用品']);
  d = toggleTag(d, '食費');
  assert.deepEqual(d.categories, ['日用品']);
  assert.equal(d.category, '日用品');
  assert.deepEqual(toggleTag(d, '日用品').categories, ['日用品'], 'last tag stays');
});

test('category totals count a multi-tag expense under each tag', () => {
  const e = (id: string, amount: string, categories: string[]): Expense => ({ ...draft({ amount, category: categories[0]!, categories }), id });
  const totals = categoryTotals([e('1', '1000', ['食費', '日用品']), e('2', '500', ['食費']), e('3', '300', ['旅行'])], ['食費', '日用品', 'その他']);
  assert.deepEqual(totals, [{ name: '食費', value: 1500 }, { name: '日用品', value: 1000 }, { name: '旅行', value: 300 }]);
});

test('warnings are routed to their form field', () => {
  assert.equal(warningField(GUESSED_DATE_WARNING), 'date');
  assert.equal(warningField('口座明細に店舗名が表示されていません。店舗名を入力してください。'), 'storeName');
  assert.equal(warningField('支払金額を特定できません。残高・ポイントと区別して確認してください。'), 'amount');
  assert.equal(warningField('お預り－お釣りは460円です。合計との違いを確認してください。'), 'amount');
  assert.equal(warningField('取引種別：チャージ。通常の購入とは限りません。'), 'general');
});

test('picked images: screenshots vs paper receipt photos', () => {
  const screen = { width: 393, height: 852 };
  assert.equal(guessImageSource({ uri: 'file:///a/IMG_1.PNG', width: 1179, height: 2556, mimeType: 'image/png' }, screen), 'screenshot');
  assert.equal(guessImageSource({ uri: 'file:///a/x.jpg', width: 1179, height: 2556, mimeType: 'image/jpeg' }, screen), 'screenshot', 'same proportions as the screen');
  assert.equal(guessImageSource({ uri: 'file:///a/Screenshot_20261207.jpg', width: 1080, height: 2400 }, screen), 'screenshot');
  assert.equal(guessImageSource({ uri: 'file:///a/IMG_2.HEIC', width: 3024, height: 4032, mimeType: 'image/heic' }, screen), 'receipt');
  assert.equal(guessImageSource({ uri: 'file:///a/IMG_3.jpg', width: 4032, height: 3024, mimeType: 'image/jpeg' }, screen), 'receipt');
});
