import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicates, findSimilar } from '../src/services/duplicates';
import { cleanStoreName } from '../src/services/parser';
import { parsePaymentText } from '../src/services/payments';
import type { Expense, ExpenseDraft } from '../src/types/expense';

const saved = (id: number, storeName: string, date: string, amount: string): Expense => ({ id: String(id), createdAt: id, storeName, date, amount, category: '食費', paymentMethod: 'PayPay', note: '', sourceType: 'payment_screenshot', confidence: 1, rawText: '' });
const draft = (storeName: string, date: string, amount: string, over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({ storeName, date, amount, category: '食費', paymentMethod: 'PayPay', note: '', sourceType: 'payment_screenshot', confidence: 1, rawText: 'x', ...over });

test('logo text and joined amounts are removed from screenshot store names', () => {
  assert.equal(cleanStoreName('uber Uber Eats ¥1,270'), 'Uber Eats');
  assert.equal(cleanStoreName('uber Uber Eats 1,270'), 'Uber Eats');
  assert.equal(cleanStoreName('Uber Eats Uber Eats'), 'Uber Eats');
  assert.equal(cleanStoreName('マクドナルド マクドナルド 横浜店'), 'マクドナルド 横浜店');
  assert.equal(cleanStoreName('ローソンストア100'), 'ローソンストア100');
  assert.equal(cleanStoreName('R dining 二子玉川店'), 'R dining 二子玉川店');
  const [r] = parsePaymentText(['uber Uber Eats ￥1,270', '2026/12/10 19:02', '支払い完了']);
  assert.equal(r!.draft.storeName, 'Uber Eats');
  assert.equal(r!.draft.amount, '1270');
});

test('scanning something already saved is flagged as similar', () => {
  const history = [saved(1, 'Uber Eats', '2026-12-10', '1270'), saved(2, 'ローソン 横浜店', '2026-12-08', '648')];
  assert.equal(findSimilar(draft('uber Uber Eats', '2026-12-10', '1270'), history)[0]?.level, 'strong');
  assert.equal(findSimilar(draft('ローソン 新宿店', '2026-12-10', '648'), history)[0]?.reason, '同じ店舗・金額（2日違い）');
  assert.equal(findSimilar(draft('ウーバーイーツ', '2026-12-10', '1270'), history)[0]?.level, 'strong', 'same chain under another spelling');
  assert.equal(findSimilar(draft('知らない店', '2026-12-10', '1270'), history)[0]?.reason, '同じ日付・金額');
  assert.equal(findSimilar(draft('知らない店', '2026-12-10', '1270', { dateGuessed: true }), history).length, 0, 'a guessed date alone is not evidence');
  assert.equal(findSimilar(draft('Uber Eats', '2026-12-20', '1270'), history).length, 0);
  assert.equal(findSimilar(draft('Uber Eats', '2026-12-10', '1271'), history).length, 0);
});

test('save-time duplicate check is chain-aware but still needs the same date', () => {
  const history = [saved(1, '株式会社ローソン', '2026-12-08', '648')];
  assert.equal(findDuplicates(draft('LAWSON', '2026-12-08', '648'), history).length, 1);
  assert.equal(findDuplicates(draft('ローソン', '2026-12-09', '648'), history).length, 0);
});
