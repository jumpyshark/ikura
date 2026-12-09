# Payment screenshot extraction

This increment preserves OCR-first processing and mandatory confirmation. It adds a TypeScript semantic parser and duplicate review, with no new native dependencies.

## Implemented

- Normalize full-width text, restore positioned OCR rows, and retain the receipt parser for paper receipts.
- Split supported dated history layouts into separate review drafts. Save or skip each draft; never bulk-save an image automatically.
- Distinguish purchases, pending/failed payments, incoming money, top-ups, transfers, refunds, and unknown records. Non-purchase drafts require an additional confirmation before recording them as an expense.
- Prefer labelled payment amounts; exclude balances, points, taxes, identifiers and cash tender/change. Keep ambiguous amounts blank.
- Recognize explicit merchant fields and common provider names, without requiring the provider to be known.
- Leave missing/placeholder years blank. Foreign or uncertain currency requires manual yen entry; no exchange rate is assumed.
- Compare saved SQLite expenses by amount, normalized merchant (including selected aliases), and date. Exact matches are strong warnings; same-day equal amounts and nearby posting dates are weaker warnings. Editing excludes the current row. No automatic deletion or merge.

## Merchant catalog and more screenshot layouts (Dec 2026)

- `src/services/merchants.ts` holds the built-in chain catalog (413 chains, 766 aliases): convenience stores, supermarkets, drugstores and dispensing pharmacies, 100-yen/home centers, electronics, apparel, department stores, fast food, family restaurants, sushi/izakaya, cafes/bakeries, delivery, railways/taxis/fuel/parking/airlines, cinemas/karaoke/amusement/streaming, books, online shops, telecom and utilities. Categories use the app defaults (食費・日用品・交通費・娯楽・医療・その他).
- Matching picks the earliest alias, then the longest (ナチュラルローソン over ローソン). Short aliases (ASCII ≤ 4 chars, ≤ 2 Japanese chars, or `^`-prefixed) must be a whole word or start a line, so GU, JAL, 西友 and ライフ do not fire inside other words. Payment brands (イオンカード, WAON, 楽天ペイ, PayPay, VISA, Suica …) are removed before matching. User/DB merchant rules still win over the catalog.
- `categoryKeywords` covers generic names (歯科クリニック → 医療, ドラッグストア → 日用品, 食堂 → 食費, カラオケ → 娯楽, コインパーキング → 交通費 …).
- New screenshot handling, with fixtures transcribed from real screens in `tests/screenshots.test.ts`:
  - **ゆうちょ通帳アプリ 入出金明細**: signed amounts (`- ¥ 328`) are the transaction and the unsigned figure under them is the balance. OCR-split voiced marks (`テ゛ ビ゛`) are rejoined. `(ユウチョデビット)` sets the payment method; the bank prints only a code such as `RT`, so the store is left blank and the original text is kept in the note.
  - **PayPay history in English or Japanese**: `yen` amounts, `Payment Completed/Accepted` statuses, PayPay Card rows (`Credit VISA`) → payment method PayPayカード, and point awards (`PayPay Points 2 pt`) are dropped.
  - **PayPay payment detail**: everything under the PayPay STEP panel, `x / y` progress figures, and buttons (Top Up / チャージ, 割り勘, Show details …) are ignored. `国内加盟店への支払いを受付` is treated as a missing store name.
  - **Card statements with one row per purchase** (`2026/12/05 セブン-イレブン 328円`) are split per row and treated as purchases when the screen says ご利用明細.
  - Status-bar clock, masked account numbers and bottom navigation (ホーム / 明細 / 送金支払 …) are removed before classification, so nav labels no longer turn the last record into a transfer.
- `Payment Accepted` / `支払い受付` stays `pending`: per PayPay's help, the PayPay Card sale is not yet confirmed and the store can still change. The user can still save it after the extra confirmation.

Known limits: Apple Wallet relative dates (「昨日」, weekday names) are not converted; Japanese bank statement codes other than ゆうちょデビット are kept as the store name for the user to edit.

## Test evidence and limits

Tests use manually transcribed text from the supplied screenshots, not OCR obtained by running those screenshots on a phone. Passing them is not a measured OCR accuracy rate. Confidence values are heuristic ranking scores, not calibrated probabilities.

The current database is yen-only. It does not separately store original currency, merchant branch, transaction ID, purchase time, accounting date, or cash/points split. Tobu's total is the purchase total (4228 yen), not cash paid after points (4000 yen).

History splitting supports the included repeated-date layouts. Unknown layouts, shared date headers, wrapped records, mixed scripts, cropped text, positive unlabelled balances, and notifications containing several dates still need a broader benchmark. A screenshot's app identity must not be inferred solely from a logo that OCR cannot read. Category is always an editable suggestion.

## Device acceptance

1. Scan/import each original sample on iOS and Android; compare real OCR rows with the text fixtures.
2. Confirm PayPay history yields three drafts with purchase/pending/top-up types; save only the purchase and skip the others.
3. Confirm bank transfers stay separate and balances are not selected.
4. Save the same purchase from a receipt and screenshot; verify duplicate warning and cancel/explicit-save choices.
5. Save two legitimate equal-value purchases separately; verify neither is deleted.
6. Close/reopen the app and confirm saved records and totals persist.
7. Test cancellation, failed OCR, and replacing an image during review.

Before claiming high accuracy, collect a held-out, redacted set of unfamiliar layouts and report exact merchant/date/amount accuracy, missed transactions, false expense classifications, abstention rate, and duplicate false positives/negatives separately.
