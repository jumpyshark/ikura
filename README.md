# ReceiptLog

React Native + Expoで開発する、OCR中心の支出管理アプリです。紙のレシートと決済アプリのスクリーンショットを読み取り、保存前に必ず利用者が確認・修正します。AIは通常のOCRとルール解析で判別できない場合だけ補助的に利用します。

## Codespacesで開始

1. GitHubの **Code → Codespaces → Create codespace on main** を選ぶ
2. 依存関係のインストール完了後、ターミナルで `npm run web` を実行
3. 転送されたポート8081をブラウザで開く

モバイル実機では `npm start` を利用します。ネイティブOCRを追加した後はExpo Goではなくdevelopment buildを使用します。

## 現在の機能

- カメラ撮影または画像選択
- Android: Google ML Kit日本語OCR / iOS: Apple Vision OCR
- 合計・日付・店舗名のルール解析と信頼度表示
- 主要チェーン413店舗の内蔵辞書と一般的な店名キーワードによる店舗名・カテゴリ推定
- PayPay（日本語・英語）、ゆうちょ通帳アプリ、カード利用明細のスクリーンショット読み取り
- 認識結果の必須確認・修正
- 撮影画面から写真ライブラリを直接選択（レシート／決済画面を自動判定）、撮影後すぐに読み取り
- カレンダーで日付選択、読み取れない日付は今日を仮入力して強調表示
- 複数カテゴリ（タグ）、複数件の読み取り結果を一覧で選択して一括保存
- 手入力、編集、削除、検索、カテゴリ絞り込み
- 月別履歴、月間予算、残額、カテゴリ別グラフ
- カテゴリ追加・削除と端末内保存
- 低信頼度時だけ利用できる任意AIフォールバック

## Webと実機

Web版では全画面、手入力、履歴、集計を確認できます。OCRはネイティブ機能のためExpo Goでは動かず、development buildが必要です。

```sh
npm install
npm run web

# 実機OCR用（Expoアカウントが必要）
npx eas-cli login
npx eas-cli build --profile development --platform android

# APKファイルのビルド（プレビュー・インストール用）
npm run build:apk
# または: npx eas-cli build --profile preview --platform android
```

## AIフォールバック

AIは初期状態で無効です。APIキーをアプリへ埋め込まず、認証付きサーバーを用意して`.env`の`EXPO_PUBLIC_AI_FALLBACK_URL`へURLだけを設定します。信頼度75%未満のOCR結果だけが対象になり、AI利用後も確認画面を必ず通ります。

## GitHub Actionsとリリース

APK/IPAのビルドはプルリクエストや`main`へのマージでは自動実行されません。必要なときだけGitHubのActions画面から個別のビルドを手動実行できます。

ダウンロード可能な配布物は、Actions画面から次のいずれかを手動実行して作成できます。

- **Publish Android release (APK only)**: Androidだけをビルドし、`ReceiptLog.apk`を公開します。
- **Publish iOS release (unsigned IPA only)**: iOSだけをビルドし、`ReceiptLog-unsigned.ipa`を公開します。
- **Publish mobile release (APK + IPA)**: 両方をビルドしてまとめて公開します。

各ワークフローで`v1.0.0`のようなリリースタグを入力します。APKとIPAを別々に実行するときも同じタグを指定すれば、同じGitHub Releaseへ両方のファイルを追加できます。同じプラットフォームを同じタグで再実行すると、その添付ファイルだけが置き換わります。

IPAは未署名です。そのままApp Store経由でインストールすることはできず、別途署名または対応したサイドロード手順が必要です。

### Androidビルドの警告を確認する

`Deprecated Gradle features were used in this build, making it incompatible with Gradle 10`は、Gradle 9が依存プラグインの将来の非互換性を知らせる警告であり、それ自体はビルド失敗の原因ではありません。Androidワークフローは`--warning-mode all`と`--stacktrace`を使用し、実際に失敗した処理と個別の非推奨警告をログへ出力します。失敗時にはActions実行画面のArtifactsから`android-gradle-build-log`をダウンロードできます。ログ内で最初に現れる`FAILURE:`または`What went wrong:`の内容を確認してください。

### CaptureFlowの競合を解決する

`src/components/CaptureFlow.tsx`で競合した場合は、短い「自動補正済み」表示、プレビュー直後の「この画像を使う」、必要な場合だけ表示する前後移動、インラインスタイルの「この撮影を破棄」を含む新しいUI側を残します。`s.discard`を参照する古い側は残さないでください。競合マーカーをすべて削除した後、`npm run typecheck`と`npm run test:parser`を実行します。テストは未解決の競合マーカーと古いdiscardスタイル参照も検出します。

## 今後の改善

1. 実レシートのテストデータ追加と抽出ルール改善
2. CSVエクスポート
3. SQLiteへの保存層移行
4. AIフォールバック用サーバー実装
