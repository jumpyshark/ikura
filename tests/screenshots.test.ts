import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePaymentText, parseDocument } from '../src/services/payments';
import { parseReceiptText, repairKana } from '../src/services/parser';
import { findKnownMerchant, merchantCatalog } from '../src/services/merchants';

// Rows below are transcribed from real screenshots (Dec 2026), in the row order
// reconstructReceiptRows produces: text on the same visual line is joined with a space.

test('ゆうちょ通帳アプリ: signed debit amounts, positive balances ignored, split dakuten repaired', () => {
  const debit = 'RT　(ユウチョデ゛ ビ゛ ット)';
  const rows = [
    '14:08', '*****-****9701', '前の月', '2026年12月', 'すべて', '新着順', '残高',
    '2026.12.05', `${debit} - ¥ 328`, '¥ 48,097',
    '2026.12.05', `${debit} - ¥ 400`, '¥ 48,425',
    '2026.12.05', `${debit} - ¥ 590`, '¥ 48,825',
    '2026.12.05', `${debit} - ¥ 200`, '¥ 49,415',
    '2026.12.03', `${debit} - ¥ 426`, '¥ 49,615',
    '2026.12.02', `${debit} - ¥ 160`, '¥ 50,041',
    '2026.12.01', `${debit} - ¥ 542`, '¥ 50,201',
    'ホーム', '明細', '送金支払', 'グラフ', 'メニュー',
  ];
  const r = parsePaymentText(rows);
  assert.equal(r.length, 7);
  assert.deepEqual(r.map((x) => x.draft.amount), ['328', '400', '590', '200', '426', '160', '542']);
  assert.deepEqual(r.map((x) => x.draft.date), ['2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-03', '2026-12-02', '2026-12-01']);
  assert.ok(r.every((x) => x.kind === 'expense'), 'debit rows (incl. the one above the nav bar) are purchases');
  assert.ok(r.every((x) => x.draft.paymentMethod === 'ゆうちょデビット'));
  assert.ok(r.every((x) => x.draft.storeName === ''), 'bank shows a code, not the store');
  assert.match(r[0]!.draft.note, /RT/);
  assert.ok(r[0]!.draft.warnings!.some((w) => w.includes('店舗名')));
});

test('balance-only layout still works when amount and description are separate rows', () => {
  const r = parsePaymentText(['入出金明細', '2026.12.05', 'RT (ユウチョデビット)', '-¥328', '¥48,097', '2026.12.03', 'RT (ユウチョデビット)', '−¥426', '¥49,615']);
  assert.deepEqual(r.map((x) => x.draft.amount), ['328', '426']);
});

test('PayPay history (English UI): card payments split, point awards dropped', () => {
  const r = parsePaymentText([
    'PG_ワイヤレスゲート 4,601 yen', '2026/12/07 11:03', 'PayPay Card VISA', 'Payment Accepted',
    'PayPay Points 2 pt', '2026/12/07 6:32', 'Award in Process',
    'PayPay Points 4 pt', '2026/12/07 6:30', 'Award in Process',
    '吉野家 523 yen', '横浜駅きた西口', '2026/12/07 6:30', 'Credit VISA', 'Payment Completed',
    'すき家 500 yen', '鶴屋町店', '2026/12/07 1:49', 'Credit VISA', 'Payment Completed',
  ]);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.draft.storeName), ['PG_ワイヤレスゲート', '吉野家', 'すき家']);
  assert.deepEqual(r.map((x) => x.draft.amount), ['4601', '523', '500']);
  assert.deepEqual(r.map((x) => x.draft.date), ['2026-12-07', '2026-12-07', '2026-12-07']);
  assert.deepEqual(r.map((x) => x.kind), ['pending', 'expense', 'expense']);
  assert.deepEqual(r.map((x) => x.draft.category), ['その他', '食費', '食費']);
  assert.ok(r.every((x) => x.draft.paymentMethod === 'PayPayカード'));
});

test('PayPay payment detail (English UI): ignores STEP progress, buttons and pending points', () => {
  const [r, ...rest] = parsePaymentText([
    '14:10', 'PG_ワイヤレスゲート', '2026/12/7 11:03', '4,601 yen', 'Payment Accepted',
    'Personal Use : One-time Payment', 'Show details', 'Pending Points', '46 pt',
    'PayPay STEP', 'Payments (≥200 yen) Amount Spent', '9 times 7,814 yen', '/ 30 times / 100,000 yen',
    'Total Left for +0.5% Next Month: 21 times+92,186 yen',
    'Set Auto Top-Up', 'Top Up', 'Split This Payment', 'Having trouble?',
  ]);
  assert.equal(rest.length, 0);
  assert.equal(r!.draft.amount, '4601');
  assert.equal(r!.draft.storeName, 'PG_ワイヤレスゲート');
  assert.equal(r!.draft.date, '2026-12-07');
  assert.equal(r!.kind, 'pending', 'Payment Accepted = PayPay Card sale not yet confirmed');
});

test('PayPay payment detail (Japanese UI) with STEP panel and チャージ button', () => {
  const [r] = parsePaymentText([
    '吉野家', '横浜駅きた西口', '2026年12月7日 6時30分', '523円', '支払い完了', '個人利用：一括払い', '詳細を表示',
    '付与予定ポイント 15pt', 'PayPayステップ', 'お支払い回数(200円以上) 利用金額', '9回 7,814円', '/ 30回 / 100,000円',
    '来月+0.5%まで あと21回+92,186円', 'オートチャージ設定', 'チャージ', '割り勘', 'お困りですか？',
  ]);
  assert.equal(r!.draft.amount, '523');
  assert.equal(r!.kind, 'expense');
  assert.equal(r!.draft.storeName, '吉野家');
  assert.equal(r!.draft.category, '食費');
});

test('PayPay Card placeholder merchant is left blank for the user', () => {
  const [r] = parsePaymentText(['国内加盟店への支払いを受付', '2026/12/07 11:03', '1,200円', '支払い受付', 'PayPayカード']);
  assert.equal(r!.draft.storeName, '');
  assert.equal(r!.draft.amount, '1200');
  assert.ok(r!.draft.warnings!.some((w) => w.includes('店舗名')));
});

test('card app one-line statement rows (date, merchant, amount on one line)', () => {
  const r = parsePaymentText([
    'ご利用明細', '2026/12/05 セブン-イレブン横浜西口店 328円', '2026/12/04 スターバックス コーヒー 650円', '2026/12/03 ENEOS 4,980円',
  ]);
  assert.equal(r.length, 3);
  assert.deepEqual(r.map((x) => x.draft.amount), ['328', '650', '4980']);
  assert.deepEqual(r.map((x) => x.draft.category), ['食費', '食費', '交通費']);
  assert.equal(r[0]!.draft.storeName, 'セブン-イレブン横浜西口店');
});

test('楽天ペイ detail with weekday and points', () => {
  const [r] = parsePaymentText(['楽天ペイ', 'お支払い完了', 'ローソン 横浜駅西口店', '2026/12/05(土) 08:12', '¥328', '獲得予定ポイント 3']);
  assert.equal(r!.draft.amount, '328');
  assert.equal(r!.draft.storeName, 'ローソン 横浜駅西口店');
  assert.equal(r!.draft.paymentMethod, '楽天ペイ');
  assert.equal(r!.draft.category, '食費');
});

test('signed incoming money is income', () => {
  const r = parsePaymentText(['入出金明細', '2026.12.10', 'キュウヨ カ)テスト + ¥250,000', '¥300,000', '2026.12.11', 'デビット - ¥1,000', '¥299,000']);
  assert.equal(r[0]!.kind, 'income');
  assert.equal(r[0]!.draft.amount, '250000');
  assert.equal(r[1]!.kind, 'expense');
});

test('parseDocument joins positioned columns of the PayPay list', () => {
  const at = (text: string, x: number, y: number) => ({ text, frame: { x, y, width: 0.3, height: 0.02 } });
  const r = parseDocument([
    at('吉野家', 0.18, 0.10), at('523 yen', 0.8, 0.10), at('横浜駅きた西口', 0.18, 0.13), at('2026/12/07 6:30', 0.18, 0.16),
    at('Credit VISA', 0.18, 0.19), at('Payment Completed', 0.18, 0.22),
    at('すき家', 0.18, 0.30), at('500 yen', 0.8, 0.30), at('鶴屋町店', 0.18, 0.33), at('2026/12/07 1:49', 0.18, 0.36),
    at('Credit VISA', 0.18, 0.39), at('Payment Completed', 0.18, 0.42),
  ]);
  assert.deepEqual(r.map((x) => [x.draft.storeName, x.draft.amount]), [['吉野家', '523'], ['すき家', '500']]);
});

test('repairKana rejoins detached voiced marks', () => {
  assert.equal(repairKana('ユウチョテ゛ ヒ゛ ット'), 'ユウチョデビット');
  assert.equal(repairKana('ユウチョデ゛ ビ゛ ット'), 'ユウチョデビット');
  assert.equal(repairKana('ﾃﾞﾋﾞｯﾄ'.normalize('NFKC')), 'デビット');
  assert.equal(repairKana('ローソン 横浜店'), 'ローソン 横浜店');
});

test('catalog: popular chains resolve to canonical names and categories', () => {
  const cases: Array<[string[], string, string]> = [
    [['ナチュラルローソン', '麻布十番店'], 'ナチュラルローソン', '食費'],
    [['LAWSON', '横浜駅前店'], 'ローソン', '食費'],
    [['ステーキガスト 港北店'], 'ステーキガスト', '食費'],
    [['くら寿司 新横浜店'], 'くら寿司', '食費'],
    [['ツルハドラッグ'], 'ツルハドラッグ', '日用品'],
    [['TOHOシネマズ 日比谷'], 'TOHOシネマズ', '娯楽'],
    [['ENEOS Dr.Drive'], 'ENEOS', '交通費'],
    [['GU 横浜店'], 'GU', 'その他'],
    [['西友', '鶴見店'], '西友', '食費'],
    [['日本調剤 横浜薬局'], '日本調剤', '医療'],
  ];
  for (const [lines, name, category] of cases) {
    const m = findKnownMerchant(lines);
    assert.equal(m?.name, name, lines.join(' '));
    assert.equal(m?.category, category, lines.join(' '));
  }
  assert.ok(merchantCatalog.length >= 300);
});

test('catalog: short aliases and payment brands do not cause false matches', () => {
  assert.equal(findKnownMerchant(['テスト商店', 'お支払い イオンカード', 'WAON 残高']), undefined);
  assert.equal(findKnownMerchant(['9 times 7,814 yen']), undefined);
  assert.equal(findKnownMerchant(['山田精肉店', 'GUEST']), undefined);
  assert.equal(findKnownMerchant(['関西友の会']), undefined);
  assert.equal(findKnownMerchant(['ニューヨークベーグル']), undefined);
  assert.equal(findKnownMerchant(['*****-****0101']), undefined);
});

test('generic shop-type names get sensible categories', () => {
  assert.equal(parseReceiptText(['さくら歯科クリニック', '2026/12/01', '合計 3,200円']).category, '医療');
  assert.equal(parseReceiptText(['まちのドラッグストア', '2026/12/01', '合計 980円']).category, '日用品');
  assert.equal(parseReceiptText(['駅前食堂 ふじ', '2026/12/01', '合計 750円']).category, '食費');
  assert.equal(parseReceiptText(['みなとカラオケ', '2026/12/01', '合計 1,500円']).category, '娯楽');
  assert.equal(parseReceiptText(['中央コインパーキング', '2026/12/01', '合計 600円']).category, '交通費');
});
