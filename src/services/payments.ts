import type { ExpenseDraft } from '../types/expense';
import type { MerchantRule } from './database';
import { cleanStoreName, normalize, parseReceiptText, parseStructuredReceipt, reconstructReceiptRows, type PositionedTextLine } from './parser';

export type TransactionKind = 'expense' | 'income' | 'topup' | 'transfer' | 'refund' | 'pending' | 'unknown';

export const transactionLabels: Record<TransactionKind, string> = {
  expense: '購入・支払い',
  income: '入金',
  topup: 'チャージ',
  transfer: '送金・振替',
  refund: '返金',
  pending: '処理中・未完了',
  unknown: '種別不明',
};

export type PaymentCandidate = {
  draft: ExpenseDraft;
  kind: TransactionKind;
};

const datePattern = /(?:20\d{2}|令和\s*\d{1,2}|R\d{1,2})\s*[年./-]\s*\d{1,2}\s*[月./-]\s*\d{1,2}日?/;
const moneyPattern = /(?:(?:[¥￥]|JPY)\s*(-?\d[\d,]*(?:\.\d{1,2})?)|(-?\d[\d,]*(?:\.\d{1,2})?)\s*(?:円|yen\b|JPY\b))/gi;
const hasMoney = /[¥￥]\s*-?\d|JPY\s*\d|\d\s*(?:円|yen\b|JPY\b)/i;
/** "- ¥ 328" / "+¥1,000": the sign sits before the currency mark (bank and card statements). */
const signedMoney = /(?:^|\s)([-+ー一])\s*(?:[¥￥]|JPY)\s*(\d[\d,]*)/i;
const excludedNoisePattern = /残高|余额|餘額|balance|ポイント|points?\b|\d\s*pt\b|伝票|番号|税|小計|お預|お釣|商品価格/i;
/** Progress widgets such as PayPay STEP: "9回 / 30回", "7,814円 / 100,000円", "あと21回+92,186円". */
const progressNoise = /(?:円|yen|回|times?)\s*\/|^\s*\/\s*\d|\s\/\s+[¥￥]?\d|\d\s*(?:回|times?\b)|あと\s*\d|Total Left|Next Month|≥|\d\s*円以上|達成/i;
/** Status labels that end one record in a history list. */
const statusRow = /支払.*完了|チャージ完了|支払い?受付|受取完了|送金完了|返金完了|取消|キャンセル|付与(?:中|予定|完了)|Payment\s+(?:Completed|Accepted|Canceled|Cancelled|Failed|Refunded)|Award(?:ed|\s+in\s+Process)|Top-?\s*up\s+Completed|^(?:Completed|Received|Sent)$/i;
/** App navigation, buttons and status-bar text that never belong to a transaction. */
const uiChrome = /^(?:ホーム|明細|送金支払い?|送金・支払い?|グラフ|メニュー|前の月|次の月|前月|翌月|すべて|新着順|古い順|日付順|金額順|残高|絞り込み|検索|戻る|閉じる|詳細|詳細を表示|詳細を見る|もっと見る|Show details|Hide details|Top Up|チャージ|オートチャージ設定|Set Auto Top-?Up|Split This Payment|割り勘(?:する)?|Having trouble\??|お困りですか[?？]?|お困りの方はこちら|ヘルプ|Help|送る|受け取る|スキャン|支払う|ウォレット|アカウント|Wallet|Account|Send|Receive|Scan|Pay|Home|シェア|Share|レシートを登録|領収書を発行)$/i;
const statusBarTime = /^\d{1,2}:\d{2}(?:\s*(?:AM|PM))?$/i;
const maskedAccount = /^[*＊•●]{2,}/;
const stepMarker = /PayPay\s*STEP|PayPayステップ/i;
const pointsOnly = /\d\s*pt\b|ポイント|Points?\b/i;
/** PayPay Card shows this instead of the store until the sale is confirmed. */
const placeholderMerchant = /(?:国内|海外)?加盟店への支払いを受付/;
const bankDebitMarker = /[(（]\s*(ゆうちょ|ユウチョ)\s*デビット\s*[)）]/;

/** Detects payment method / provider from text */
export function detectPaymentProvider(text: string): string | undefined {
  const providers: Array<[RegExp, string]> = [
    [/PayPay/i, 'PayPay'],
    [/LINE\s*Pay/i, 'LINE Pay'],
    [/楽天ペイ|Rakuten\s*Pay|Rpay/i, '楽天ペイ'],
    [/d\s*払い/i, 'd払い'],
    [/Alipay|支付宝/i, 'Alipay'],
    [/au\s*PAY/i, 'au PAY'],
    [/メルペイ|Merpay/i, 'メルペイ'],
    [/ゆうちょ\s*デビット|ユウチョ\s*デビット/i, 'ゆうちょデビット'],
    [/ゆうちょ\s*Pay/i, 'ゆうちょPay'],
    [/ファミペイ|FamiPay/i, 'ファミペイ'],
    [/Suica/i, 'Suica'],
    [/PASMO/i, 'PASMO'],
    [/ICOCA/i, 'ICOCA'],
    [/Apple\s*Pay/i, 'Apple Pay'],
    [/Google\s*Pay/i, 'Google Pay'],
    [/QUICPay/i, 'QUICPay'],
    [/\biD\b/, 'iD'],
    [/WAON/i, 'WAON'],
    [/nanaco/i, 'nanaco'],
    [/Edy/i, '楽天Edy'],
    [/VISA/i, 'Visa'],
    [/MasterCard/i, 'Mastercard'],
    [/JCB/i, 'JCB'],
    [/AMEX|American\s*Express/i, 'American Express'],
  ];

  for (const [pattern, name] of providers) {
    if (pattern.test(text)) {
      return name;
    }
  }
  return undefined;
}

/** Classifies transaction kind based on key terms */
export function classifyTransactionKind(text: string): TransactionKind {
  if (/キャンセル|取消|失敗|未完了|支払い受付|支払.*受付|処理中|保留|pending|failed|Payment\s+Accepted|in\s+Process|Processing|Canceled|Cancelled/i.test(text)) {
    return 'pending';
  }
  if (/返金|返品|退款|refund/i.test(text)) {
    return 'refund';
  }
  if (/チャージ|充值|top.?up|Added\s+Money/i.test(text)) {
    return 'topup';
  }
  if (/送金|振込|振替|转账|transfer|ATM|引出|出金|^Sent\b/im.test(text)) {
    return 'transfer';
  }
  if (/受取|受け取|入金|收款|received|利息|給与|給料|賞与/i.test(text)) {
    return 'income';
  }
  if (/支払|お会計|決済完了|利用金額|ご利用|利用通知|利用速報|ご利用店|購入|付款|支付成功|实付|paid|purchase|amount paid|Payment\s+Completed|デビット|debit|口座振替|自動払込|引落/i.test(text)) {
    return 'expense';
  }
  return 'unknown';
}

/** Removes amounts, dates, times and weekday markers so only a name remains. */
function nameOnly(row: string): string {
  return row
    .replace(/(^|\s)[-+ー一]\s*(?=[¥￥]|JPY)/gi, '$1')
    .replace(moneyPattern, ' ')
    .replace(new RegExp(datePattern.source, 'g'), ' ')
    .replace(/20XX\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{1,2}/gi, ' ')
    .replace(/[(（]\s*(?:[月火水木金土日](?:曜日?)?|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s*[)）]/gi, ' ')
    .replace(/[(（]?GMT[^)）]*[)）]?/gi, ' ')
    .replace(/\d{1,2}\s*[:時]\s*\d{2}(?:\s*分)?(?:\s*[:]\s*\d{2}|\s*\d{1,2}\s*秒)?(?:\s*(?:AM|PM))?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Parses a block of text lines from a digital payment screenshot */
function parseBlock(inputRows: string[], rules: MerchantRule[], defaultPaymentMethod?: string, defaultKind: TransactionKind = 'unknown'): PaymentCandidate {
  // Everything below a PayPay STEP panel is campaign progress, not this payment.
  const stepIndex = inputRows.findIndex((row) => stepMarker.test(row));
  const rows = stepIndex >= 0 ? inputRows.slice(0, stepIndex) : inputRows;
  const text = rows.join('\n');
  const draft = parseReceiptText(rows, rules);
  const warnings: string[] = [];
  const sign = rows.map((row) => row.match(signedMoney)?.[1]).find(Boolean);
  let kind = classifyTransactionKind(text);
  if (kind === 'unknown' && sign) kind = sign === '+' ? 'income' : 'expense';
  if (kind === 'unknown') kind = defaultKind;

  draft.sourceType = 'payment_screenshot';
  let paymentMethod = defaultPaymentMethod ?? detectPaymentProvider(text) ?? '未設定';
  if (paymentMethod === 'PayPay' && /PayPay\s*(?:Card|カード|クレジット)|^Credit\b|^クレジット/im.test(text)) paymentMethod = 'PayPayカード';
  draft.paymentMethod = paymentMethod;

  // Explicit merchant labels override app UI headers and navigation text
  const merchantLabel = /^(?:ご利用店(?:舗)?名?|利用店舗|利用先|ご利用先|利用サービス|加盟店名?|店舗名|お支払い?先|支払先|商户(?:名称)?|收款方|merchant|store|shop|paid\s+to)\s*[:：]?\s*(.*)$/i;
  const labelledIndex = rows.findIndex((row) => merchantLabel.test(row));
  const explicitMerchant = labelledIndex >= 0
    ? rows[labelledIndex]!.match(merchantLabel)?.[1]?.trim() || rows[labelledIndex + 1]
    : undefined;

  const UI_NOISE = /支払|完了|確認|取引|履歴|レポート|すべて|通知|速報|利用日時|日時|残高|ポイント|points?\b|\bpt\b|合計|金額|価格|料金|伝票|番号|戻る|閉じる|GMT|受付|Payment|Award|Personal Use|One-time|個人利用|一括|PayPay\s*(?:Card|カード|クレジット)|^Credit\b|クレジット|VISA|Mastercard|JCB|\d{1,2}:\d{2}|20\d{2}[年./-]/i;

  const paymentTargetMatch = rows.find((row) => /に支払い/.test(row))?.replace(/に支払い.*$/, '');
  let bankNote = '';
  const genericStoreLine = rows.map((row) => {
    const debit = row.match(bankDebitMarker);
    if (!debit) return nameOnly(row);
    const rest = nameOnly(row.replace(bankDebitMarker, ' '));
    bankNote = `明細表記: ${nameOnly(row)}`;
    // Bank statements print a short code instead of the store (e.g. "RT").
    return /^[A-Za-z0-9]{1,3}$/.test(rest) ? '' : rest;
  }).find(
    (name) => name.length >= 2 &&
      !UI_NOISE.test(name) &&
      !placeholderMerchant.test(name) &&
      (name.match(/\p{L}/gu)?.length ?? 0) >= 2 &&
      name !== defaultPaymentMethod
  );

  const placeholder = rows.some((row) => placeholderMerchant.test(row));
  const detectedStoreName = cleanStoreName(explicitMerchant || paymentTargetMatch || (placeholder ? '' : genericStoreLine) || '');
  draft.storeName = detectedStoreName;
  draft.category = detectedStoreName ? parseReceiptText([detectedStoreName], rules).category : 'その他';
  if (bankDebitMarker.test(text)) {
    draft.paymentMethod = 'ゆうちょデビット';
    draft.note = bankNote;
    if (!detectedStoreName) warnings.push('口座明細に店舗名が表示されていません。店舗名を入力してください。');
  }
  if (placeholder) {
    warnings.push('店舗名は支払い確定後に表示されます。店舗名を入力してください。');
  }

  // Score candidate amounts
  const rankedAmountScores = new Map<string, number>();
  const blockHasSigned = Boolean(sign);

  rows.forEach((row, rowIndex) => {
    if (excludedNoisePattern.test(row) || progressNoise.test(row)) return;

    const signed = row.match(signedMoney);
    if (signed) {
      const value = Number(signed[2]!.replace(/,/g, ''));
      if (value > 0 && Number.isSafeInteger(value) && value < 10_000_000) {
        rankedAmountScores.set(String(value), Math.max(rankedAmountScores.get(String(value)) ?? 0, 95));
      }
      return;
    }

    const labelPattern = /お支払い?合計|支払金額|利用金額|ご利用金額|決済金額|実支払|实付|amount paid|total/i;
    const matches: RegExpMatchArray[] = [...row.matchAll(moneyPattern)];
    const labelledValueMatch = row.match(/(?:お支払い?合計|支払金額|ご?利用金額|決済金額)\s*[:：]?\s*(\d[\d,]*)\s*$/);

    if (!matches.length && labelledValueMatch) {
      matches.push(labelledValueMatch);
    }

    // On statements that show signed amounts, an unsigned bare amount is the running balance.
    const isBareAmount = !nameOnly(row);
    const baseScore = blockHasSigned && isBareAmount
      ? 20
      : labelPattern.test(row)
      ? 100
      : rowIndex > 0 && labelPattern.test(rows[rowIndex - 1]!)
      ? 90
      : 50;

    for (const match of matches) {
      const rawValueStr = (match[1] ?? match[2])!.replace(/,/g, '');
      const parsedVal = Number(rawValueStr);
      if (parsedVal > 0 && Number.isSafeInteger(parsedVal) && parsedVal < 10_000_000) {
        const valKey = String(parsedVal);
        rankedAmountScores.set(valKey, Math.max(rankedAmountScores.get(valKey) ?? 0, baseScore));
      }
    }
  });

  const sortedAmounts = [...rankedAmountScores.entries()].sort((a, b) => b[1] - a[1]);
  const isCertain = sortedAmounts.length === 1 ||
    (sortedAmounts.length > 1 && sortedAmounts[0]![1] - sortedAmounts[1]![1] >= 30);

  draft.amount = isCertain ? sortedAmounts[0]![0] : '';
  draft.amountCandidates = sortedAmounts.map(([val]) => val);
  draft.warnings = warnings;

  if (!draft.amount) {
    draft.warnings.push('支払金額を特定できません。残高・ポイントと区別して確認してください。');
  }

  if (!draft.date || /20XX/i.test(text)) {
    draft.date = '';
    draft.warnings.push('取引日を確認してください。年は推測していません。');
  }

  if (kind !== 'expense') {
    draft.warnings.push(
      `取引種別：${transactionLabels[kind]}。通常の購入とは限りません。支出として記録するか確認してください。`
    );
  }

  if (/Alipay|支付宝|CNY|RMB|\d\s*元|USD|US\$|\$\s*\d/i.test(text)) {
    draft.amount = '';
    draft.amountCandidates = [];
    draft.warnings.push('通貨を確認してください。このアプリの金額欄は日本円です。自動換算はしていません。');
  }

  draft.fieldConfidence = {
    storeName: detectedStoreName ? (explicitMerchant ? 0.9 : 0.6) : 0,
    date: draft.date ? 0.85 : 0,
    amount: draft.amount ? 0.8 : 0,
    category: 0.5,
  };

  draft.confidence = Object.values(draft.fieldConfidence).reduce((a, b) => a + b, 0) / 4;

  return { draft, kind };
}

/** Parses payment screenshot text, splitting history/statement screens into individual records */
export function parsePaymentText(input: string[], rules: MerchantRule[] = []): PaymentCandidate[] {
  const allRows = input
    .flatMap((row) => normalize(row).split(/\r?\n/))
    .map((row) => row.trim())
    .filter(Boolean);

  const fullText = allRows.join('\n');
  const paymentMethod = detectPaymentProvider(fullText);
  const rows = allRows.filter((row) => !uiChrome.test(row) && !statusBarTime.test(row) && !maskedAccount.test(row));

  const dateIndices = rows.flatMap((row, index) => (datePattern.test(row) ? [index] : []));
  const moneyRows = rows.filter((row) => hasMoney.test(row)).length;
  const isHistoryView = dateIndices.length > 1 &&
    (/履歴|明細|history|statement|activity|transactions/i.test(fullText) ||
      rows.filter((row) => /送金|振込|に支払い|チャージ/.test(row)).length > 1 ||
      rows.filter((row) => statusRow.test(row)).length > 1 ||
      moneyRows >= dateIndices.length);

  if (!isHistoryView) {
    return [parseBlock(rows, rules, paymentMethod)];
  }

  const startsWithDate = rows.slice(0, dateIndices[0]).every((row) => !hasMoney.test(row));
  const boundaries = startsWithDate
    ? dateIndices
    : dateIndices.map((index) => {
        let start = index;
        while (
          start > 0 &&
          !datePattern.test(rows[start - 1]!) &&
          !statusRow.test(rows[start - 1]!) &&
          !/履歴|レポート|すべて|20\d{2}年\d+月$/.test(rows[start - 1]!)
        ) {
          start--;
        }
        return start;
      });

  // Card statements list purchases without a per-row status word.
  const statementKind: TransactionKind = /ご利用明細|カード利用明細|ご利用履歴|カードご利用|card\s+statement/i.test(fullText) ? 'expense' : 'unknown';
  const blocks = boundaries.map((start, i) => rows.slice(start, boundaries[i + 1] ?? rows.length));
  // Point awards ("PayPay Points 2 pt") are listed between payments but are not spending.
  const spending = blocks.filter((block) => block.some((row) => hasMoney.test(row)) || !block.some((row) => pointsOnly.test(row)));
  return (spending.length ? spending : blocks).map((block) => parseBlock(block, rules, paymentMethod, statementKind));
}

/** Document entry point routing paper receipts vs digital payment screenshots */
export function parseDocument(lines: PositionedTextLine[], rules: MerchantRule[] = []): PaymentCandidate[] {
  const rows = reconstructReceiptRows(lines);
  const text = rows.join('\n');
  const isPaperReceipt = /領収|レシート|小計|お釣|お預/.test(text) && /合\s*計/.test(text);

  if (isPaperReceipt) {
    return [{ draft: parseStructuredReceipt(lines, rules), kind: 'expense' }];
  }

  return parsePaymentText(rows, rules);
}
