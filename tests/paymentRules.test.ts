import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestPaymentMethod, withSuggestedPayment } from '../src/services/categorySuggest';
import { detectReceiptPayment, parseReceiptText } from '../src/services/parser';
import type { Expense, ExpenseDraft } from '../src/types/expense';

const saved = (id: number, storeName: string, paymentMethod: string): Expense => ({ id: String(id), createdAt: id, storeName, date: '2026-12-01', amount: '500', category: '食費', paymentMethod, note: '', sourceType: 'receipt', confidence: 1, rawText: '' });
const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({ storeName: '', date: '2026-12-11', amount: '', category: 'その他', paymentMethod: '未設定', note: '', sourceType: 'receipt', confidence: 1, rawText: '', ...over });

test('receipts: cashless wording beats お預り, cash detected from 預り/釣り', () => {
  assert.equal(detectReceiptPayment('合計 ¥1,284\nお預り ¥2,000\nお釣り ¥716'), '現金');
  assert.equal(detectReceiptPayment('合計 ¥980\nお預り 交通系電子マネー ¥980'), '交通系IC');
  assert.equal(detectReceiptPayment('クレジット ¥3,200\nVISA ****1234'), 'クレジット');
  assert.equal(detectReceiptPayment('iD 支払 ¥500'), 'iD');
  assert.equal(detectReceiptPayment('合計 ¥500'), undefined);
  assert.equal(parseReceiptText(['山田商店', '2026/09/09', '合計 ¥1,284', 'お預り ¥2,000', 'お釣り ¥716']).paymentMethod, '現金');
});

test('rule order: receipt, then same store last time, then default', () => {
  const history = [saved(1, 'すき家 横浜店', '現金'), saved(2, 'すき家 鶴屋町店', 'PayPayカード')];
  assert.deepEqual(suggestPaymentMethod(draft({ storeName: 'すき家', paymentMethod: 'PayPay', rawText: 'PayPay' }), history, '現金'), { method: 'PayPay', source: 'receipt' });
  assert.deepEqual(suggestPaymentMethod(draft({ storeName: 'すき家 渋谷店' }), history, '現金'), { method: 'PayPayカード', source: 'history' });
  assert.deepEqual(suggestPaymentMethod(draft({ storeName: '新しいお店' }), history, '現金'), { method: '現金', source: 'default' });
  assert.equal(suggestPaymentMethod(draft({ storeName: '新しいお店' }), history), undefined);
});

test('hand-picked payment methods are kept; stale suggestions are cleared', () => {
  const touched = draft({ storeName: 'すき家', paymentMethod: 'クレジット', paymentTouched: true });
  assert.equal(withSuggestedPayment(touched, [saved(1, 'すき家', '現金')]).paymentMethod, 'クレジット');
  const suggested = withSuggestedPayment(draft({ storeName: 'すき家' }), [saved(1, 'すき家', '現金')]);
  assert.equal(suggested.paymentMethod, '現金');
  assert.equal(suggested.paymentSource, 'history');
  const cleared = withSuggestedPayment({ ...suggested, storeName: '知らない店' }, [saved(1, 'すき家', '現金')]);
  assert.equal(cleared.paymentMethod, '未設定');
});
