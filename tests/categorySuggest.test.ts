import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storeKey, suggestCategories, withSuggestedCategories } from '../src/services/categorySuggest';
import { categoryFromText } from '../src/services/merchants';
import { parseReceiptText } from '../src/services/parser';
import { toggleTag } from '../src/services/expenseHelpers';
import type { Expense, ExpenseDraft } from '../src/types/expense';

const saved = (id: number, storeName: string, categories: string[]): Expense => ({ id: String(id), createdAt: id, storeName, date: '2026-12-01', amount: '500', category: categories[0]!, categories, paymentMethod: '現金', note: '', sourceType: 'receipt', confidence: 1, rawText: '' });
const draft = (storeName: string): ExpenseDraft => ({ storeName, date: '2026-12-11', amount: '100', category: 'その他', paymentMethod: '', note: '', sourceType: 'receipt', confidence: 1, rawText: '' });

test('learns from the last saved expense at the same store, across branches', () => {
  const history = [saved(1, 'マツモトキヨシ 横浜店', ['日用品']), saved(2, 'マツモトキヨシ 新宿店', ['医療', '日用品']), saved(3, '山田精肉店', ['食費'])];
  assert.deepEqual(suggestCategories('マツモトキヨシ 渋谷店', history), { tags: ['医療', '日用品'], source: 'history' });
  assert.equal(storeKey('かもめ食堂 本店'), storeKey('かもめ食堂'));
});

test('falls back to catalog, then generic words, then nothing', () => {
  assert.deepEqual(suggestCategories('TOHOシネマズ 日比谷', []), { tags: ['娯楽'], source: 'catalog' });
  assert.deepEqual(suggestCategories('さくら歯科', []), { tags: ['医療'], source: 'keyword' });
  assert.equal(suggestCategories('ABC合同会社', []), undefined);
  assert.equal(suggestCategories('TOHOシネマズ', [], ['食費', 'その他']), undefined, 'only suggests categories the user has');
});

test('suggestions never overwrite categories chosen by hand', () => {
  const touched = toggleTag(draft('すき家'), '娯楽');
  assert.equal(withSuggestedCategories(touched, []).categories?.includes('娯楽'), true);
  const auto = withSuggestedCategories(draft('すき家'), []);
  assert.deepEqual(auto.categories, ['食費']);
  assert.equal(auto.categorySource, 'catalog');
  assert.equal(withSuggestedCategories(draft('すき家'), [], [], true).categorySource, undefined, 'OCR results only take learned tags');
});

test('item lines decide the category when the store is unknown', () => {
  assert.equal(categoryFromText(['レギュラー 32.5L', '洗車 1回', '合計 5,800円']), '交通費');
  assert.equal(categoryFromText(['処方せん', '調剤基本料', '薬剤料']), '医療');
  assert.equal(categoryFromText(['合計 500円']), undefined);
  assert.equal(parseReceiptText(['みなと商会', '2026/12/01', '洗剤 398', 'トイレットペーパー 458', 'ゴミ袋 198', '合計 1,054円']).category, '日用品');
});
