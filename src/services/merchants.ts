/**
 * Built-in catalog of popular Japanese chains and generic shop-type keywords.
 *
 * Each entry is `[canonicalName, category, ...aliases]`. Categories use the app defaults:
 * 食費 / 日用品 / 交通費 / 娯楽 / 医療 / その他.
 *
 * Alias matching rules (see `findKnownMerchant`):
 * - Aliases are compared after NFKC, lowercasing, and removing spaces and `・.-_'`.
 * - Short aliases (ASCII ≤ 4 chars, or ≤ 2 non-ASCII chars) and aliases prefixed with `^`
 *   are "strict": ASCII ones must be a whole word, Japanese ones must start a line.
 *   This keeps "GU", "JAL", "西友", "ライフ" from matching inside unrelated words.
 * - When several merchants match, the earliest position wins, then the longest alias
 *   (so "ナチュラルローソン" beats "ローソン", "ステーキガスト" beats "ガスト").
 * - Never add bare payment brands (PayPay, 楽天, VISA, Suica …) as merchants; they are
 *   stripped from the text before matching.
 */
export type MerchantEntry = { name: string; category: string; aliases: string[] };

type Row = [name: string, category: string, ...aliases: string[]];

const F = '食費', D = '日用品', T = '交通費', E = '娯楽', M = '医療', O = 'その他';

const rows: Row[] = [
  // ── Convenience stores ──
  ['セブン-イレブン', F, 'セブン-イレブン', 'セブンイレブン', '7-Eleven', '7-ELEVEn', 'SEVEN-ELEVEN'],
  ['ファミリーマート', F, 'ファミリーマート', 'FamilyMart', 'ファミマ'],
  ['ローソン', F, 'ローソン', 'LAWSON'],
  ['ナチュラルローソン', F, 'ナチュラルローソン', 'NATURAL LAWSON'],
  ['ローソンストア100', F, 'ローソンストア100', 'LAWSON STORE 100'],
  ['ミニストップ', F, 'ミニストップ', 'MINISTOP'],
  ['デイリーヤマザキ', F, 'デイリーヤマザキ', 'Daily YAMAZAKI', 'ヤマザキショップ', 'ヤマザキデイリーストアー'],
  ['NewDays', F, 'NewDays', 'ニューデイズ', 'NEWDAYS mini'],
  ['セイコーマート', F, 'セイコーマート', 'Seicomart', 'セコマ'],
  ['ポプラ', F, '^ポプラ', 'POPLAR', '生活彩家'],
  ['コミュニティ・ストア', F, 'コミュニティ・ストア', 'コミュニティストア'],
  ['キオスク', F, 'KIOSK', 'キヨスク'],
  ['セブンティーンアイス', F, 'セブンティーンアイス'],

  // ── Supermarkets / grocery ──
  ['イオン', F, 'イオン', 'AEON', 'イオンスタイル', 'AEON STYLE'],
  ['イオンモール', O, 'イオンモール', 'AEON MALL'],
  ['マックスバリュ', F, 'マックスバリュ', 'MaxValu'],
  ['まいばすけっと', F, 'まいばすけっと', 'my basket'],
  ['ダイエー', F, 'ダイエー', 'daiei'],
  ['イオンフードスタイル', F, 'イオンフードスタイル'],
  ['イトーヨーカドー', F, 'イトーヨーカドー', 'イトーヨーカ堂', 'Ito Yokado', 'ヨーカドー'],
  ['ヨークマート', F, 'ヨークマート', '^ヨーク', 'York Mart'],
  ['ヨークベニマル', F, 'ヨークベニマル'],
  ['西友', F, '西友', 'SEIYU', 'LIVIN'],
  ['ライフ', F, '^ライフ', '^LIFE'],
  ['サミット', F, '^サミット', 'SUMMIT'],
  ['マルエツ', F, 'マルエツ', 'maruetsu', 'マルエツプチ'],
  ['オーケー', F, 'オーケーストア', 'オーケー', 'OKストア', 'OK STORE'],
  ['業務スーパー', F, '業務スーパー'],
  ['ヤオコー', F, 'ヤオコー', 'YAOKO'],
  ['ベルク', F, 'ベルク', 'BELC'],
  ['いなげや', F, 'いなげや'],
  ['東急ストア', F, '東急ストア', 'プレッセ'],
  ['京王ストア', F, '京王ストア'],
  ['小田急OX', F, '小田急OX', 'Odakyu OX'],
  ['相鉄ローゼン', F, '相鉄ローゼン', 'そうてつローゼン'],
  ['成城石井', F, '成城石井', 'SEIJO ISHII'],
  ['紀ノ国屋', F, '紀ノ国屋', 'KINOKUNIYA'],
  ['クイーンズ伊勢丹', F, 'クイーンズ伊勢丹'],
  ['明治屋', F, '明治屋'],
  ['北野エース', F, '北野エース'],
  ['ピーコックストア', F, 'ピーコック', 'PEACOCK'],
  ['オオゼキ', F, 'オオゼキ'],
  ['ビッグ・エー', F, 'ビッグ・エー', 'ビッグエー', 'BIG-A'],
  ['アコレ', F, '^アコレ'],
  ['ロピア', F, 'ロピア', 'LOPIA'],
  ['オリンピック', F, 'Olympic', 'オリンピック'],
  ['カスミ', F, '^カスミ'],
  ['ベイシア', F, 'ベイシア', 'Beisia'],
  ['トライアル', F, '^トライアル'],
  ['ラ・ムー', F, 'ラ・ムー', 'ラムー'],
  ['コストコ', F, 'コストコ', 'COSTCO'],
  ['肉のハナマサ', F, 'ハナマサ'],
  ['万代', F, '万代', 'マンダイ'],
  ['関西スーパー', F, '関西スーパー'],
  ['阪急オアシス', F, '阪急オアシス'],
  ['コノミヤ', F, 'コノミヤ'],
  ['平和堂', F, '平和堂', 'アル・プラザ'],
  ['バロー', F, '^バロー', 'Valor'],
  ['アピタ', F, 'アピタ', 'APITA'],
  ['ピアゴ', F, 'ピアゴ', 'PIAGO'],
  ['フジ', F, 'フジグラン'],
  ['ゆめタウン', F, 'ゆめタウン', 'ゆめマート'],
  ['マルナカ', F, 'マルナカ'],
  ['サニー', F, '^サニー', '^SUNNY'],
  ['ハローデイ', F, 'ハローデイ'],
  ['マルショク', F, 'マルショク'],
  ['アークス', F, 'ラルズマート', 'スーパーアークス', 'ビッグハウス'],
  ['フレッセイ', F, 'フレッセイ'],
  ['原信', F, '原信'],
  ['ツルヤ', F, 'ツルヤ'],
  ['コープ', F, '^コープ', '^CO-OP', '生協', 'コープみらい', 'コープこうべ', 'パルシステム', 'おうちコープ'],
  ['オイシックス', F, 'Oisix', 'オイシックス'],
  ['ドン・キホーテ', D, 'ドン・キホーテ', 'ドンキホーテ', 'Don Quijote', 'MEGAドン・キホーテ', 'ドンキ', 'ピカソ', '^ユニー'],

  // ── Drugstores / dispensing (日用品) ──
  ['マツモトキヨシ', D, 'マツモトキヨシ', 'マツキヨ', 'matsukiyo'],
  ['ココカラファイン', D, 'ココカラファイン', 'cocokara'],
  ['ウエルシア', D, 'ウエルシア', 'Welcia', 'ハックドラッグ', 'HAC'],
  ['ツルハドラッグ', D, 'ツルハドラッグ', 'ツルハ', 'TSURUHA', 'くすりの福太郎', 'ドラッグストアウェルネス', 'レデイ薬局', 'くすりのレデイ'],
  ['スギ薬局', D, 'スギ薬局', 'スギドラッグ', '^SUGI'],
  ['サンドラッグ', D, 'サンドラッグ', 'SUNDRUG'],
  ['コスモス薬品', D, 'ドラッグストアコスモス', 'ディスカウントドラッグコスモス', 'コスモス薬品'],
  ['クリエイトSD', D, 'クリエイトSD', 'クリエイトエス・ディー', '^クリエイト'],
  ['トモズ', D, 'トモズ', "Tomod's"],
  ['ダイコクドラッグ', D, 'ダイコクドラッグ'],
  ['キリン堂', D, 'キリン堂'],
  ['クスリのアオキ', D, 'クスリのアオキ'],
  ['カワチ薬品', D, 'カワチ薬品'],
  ['ドラッグストアモリ', D, 'ドラッグストアモリ'],
  ['ゲンキー', D, 'ゲンキー', 'Genky'],
  ['V・drug', D, 'V・drug', 'Vドラッグ'],
  ['セイムス', D, 'セイムス'],
  ['薬王堂', D, '薬王堂'],
  ['サツドラ', D, 'サツドラ', 'サッポロドラッグストアー'],
  ['ドラッグイレブン', D, 'ドラッグイレブン'],
  ['スマイルドラッグ', D, 'スマイルドラッグ'],
  ['アインズ&トルペ', D, 'アインズ&トルペ', 'アインズ'],
  ['杏林堂', D, '杏林堂'],
  ['ぱぱす', D, 'どらっぐぱぱす', 'ぱぱす'],
  ['日本調剤', M, '日本調剤'],
  ['アイン薬局', M, 'アイン薬局'],
  ['クオール薬局', M, 'クオール薬局', 'QOL'],
  ['総合メディカル', M, 'そうごう薬局', '総合メディカル'],

  // ── 100-yen, home, interior, home centers ──
  ['ダイソー', D, 'ダイソー', 'DAISO', 'Standard Products', 'THREEPPY', 'スリーピー'],
  ['セリア', D, 'セリア', 'Seria'],
  ['キャンドゥ', D, 'キャンドゥ', 'Can★Do', 'CanDo'],
  ['ワッツ', D, '^ワッツ', 'Watts'],
  ['3COINS', D, '3COINS', 'スリーコインズ'],
  ['ニトリ', D, 'ニトリ', 'NITORI', 'デコホーム'],
  ['無印良品', D, '無印良品', 'MUJI'],
  ['ロフト', D, 'ロフト', 'LOFT'],
  ['ハンズ', D, '東急ハンズ', '^HANDS', '^ハンズ'],
  ['IKEA', D, 'IKEA', 'イケア'],
  ['Francfranc', D, 'Francfranc', 'フランフラン'],
  ['カインズ', D, 'カインズ', 'CAINZ'],
  ['コーナン', D, 'コーナン', 'KOHNAN'],
  ['コメリ', D, 'コメリ', 'KOMERI'],
  ['DCM', D, 'DCM', 'DCMホーマック', 'ホーマック', 'カーマ', 'ダイキ', 'ケーヨーデイツー'],
  ['ビバホーム', D, 'ビバホーム', 'スーパービバホーム'],
  ['ジョイフル本田', D, 'ジョイフル本田'],
  ['ロイヤルホームセンター', D, 'ロイヤルホームセンター'],
  ['ナフコ', D, 'ナフコ'],
  ['島忠', D, '島忠'],
  ['アイリスプラザ', D, 'アイリスプラザ'],

  // ── Electronics (その他) ──
  ['ヨドバシカメラ', O, 'ヨドバシカメラ', 'Yodobashi Camera', 'ヨドバシ', 'YODOBASHI', 'ヨドバシ.com'],
  ['ビックカメラ', O, 'ビックカメラ', 'ビッグカメラ', 'Bic Camera', 'BIC CAMERA', 'ビックロ'],
  ['ヤマダデンキ', O, 'ヤマダデンキ', 'ヤマダ電機', 'LABI'],
  ['エディオン', O, 'エディオン', 'EDION'],
  ['ケーズデンキ', O, 'ケーズデンキ'],
  ['ジョーシン', O, 'ジョーシン', 'Joshin', '上新電機'],
  ['ノジマ', O, 'ノジマ'],
  ['コジマ', O, 'コジマ'],
  ['ソフマップ', O, 'ソフマップ', 'Sofmap'],
  ['ドスパラ', O, 'ドスパラ'],
  ['Apple', O, 'Apple Store', 'APPLE.COM/BILL', 'Apple.com', 'Apple Media Services'],

  // ── Apparel / shoes (その他) ──
  ['ユニクロ', O, 'ユニクロ', 'UNIQLO'],
  ['GU', O, 'GU', 'ジーユー'],
  ['しまむら', O, 'しまむら', 'ファッションセンターしまむら', 'アベイル', '^バースデイ'],
  ['ZARA', O, 'ZARA'],
  ['H&M', O, 'H&M'],
  ['GAP', O, 'GAP'],
  ['ABCマート', O, 'ABCマート', 'ABC-MART'],
  ['ワークマン', O, 'ワークマン', 'WORKMAN', '#ワークマン女子'],
  ['西松屋', O, '西松屋'],
  ['アカチャンホンポ', O, 'アカチャンホンポ'],
  ['ライトオン', O, 'ライトオン', 'Right-on'],
  ['洋服の青山', O, '洋服の青山'],
  ['AOKI', O, 'AOKI', 'ORIHICA'],
  ['はるやま', O, 'はるやま'],
  ['コナカ', O, '^コナカ', 'SUIT SELECT', 'スーツセレクト'],
  ['GLOBAL WORK', O, 'GLOBAL WORK', 'グローバルワーク'],
  ['niko and ...', O, 'niko and'],
  ['ZOZOTOWN', O, 'ZOZOTOWN', 'ZOZO'],
  ['SHEIN', O, 'SHEIN'],

  // ── Department stores / malls / station buildings (その他) ──
  ['三越', O, '三越', '日本橋三越', '銀座三越'],
  ['伊勢丹', O, '伊勢丹', 'ISETAN'],
  ['高島屋', O, '高島屋', 'タカシマヤ', 'TAKASHIMAYA'],
  ['大丸', O, '大丸', 'DAIMARU'],
  ['松坂屋', O, '松坂屋'],
  ['阪急百貨店', O, '阪急百貨店', '阪急うめだ本店'],
  ['阪神百貨店', O, '阪神百貨店', '阪神梅田本店'],
  ['西武・そごう', O, '西武百貨店', 'そごう', 'SOGO'],
  ['東急百貨店', O, '東急百貨店'],
  ['小田急百貨店', O, '小田急百貨店'],
  ['京王百貨店', O, '京王百貨店'],
  ['松屋銀座', O, '松屋銀座', '松屋浅草'],
  ['近鉄百貨店', O, '近鉄百貨店', 'あべのハルカス'],
  ['ルミネ', O, 'ルミネ', 'LUMINE', 'NEWoMan', 'ニュウマン'],
  ['アトレ', O, 'アトレ', 'atré', 'atre'],
  ['パルコ', O, 'パルコ', 'PARCO'],
  ['マルイ', O, '^マルイ', 'OIOI', 'モディ'],
  ['ららぽーと', O, 'ららぽーと', 'LaLaport'],

  // ── Fast food / quick service (食費) ──
  ['マクドナルド', F, 'マクドナルド', "McDonald's", 'McDonalds'],
  ['モスバーガー', F, 'モスバーガー', 'MOS BURGER'],
  ['ケンタッキーフライドチキン', F, 'ケンタッキー', 'KFC', 'Kentucky'],
  ['バーガーキング', F, 'バーガーキング', 'BURGER KING'],
  ['ロッテリア', F, 'ロッテリア', 'ゼッテリア', 'LOTTERIA'],
  ['フレッシュネスバーガー', F, 'フレッシュネスバーガー', 'FRESHNESS'],
  ['ファーストキッチン', F, 'ファーストキッチン'],
  ['サブウェイ', F, 'サブウェイ', 'SUBWAY'],
  ['ドミノ・ピザ', F, 'ドミノ・ピザ', 'ドミノピザ', "Domino's"],
  ['ピザーラ', F, 'ピザーラ', 'PIZZA-LA'],
  ['ピザハット', F, 'ピザハット', 'Pizza Hut'],
  ['すき家', F, 'すき家', 'SUKIYA'],
  ['吉野家', F, '吉野家', 'YOSHINOYA'],
  ['松屋', F, '松屋', 'MATSUYA'],
  ['なか卯', F, 'なか卯'],
  ['松のや', F, '松のや'],
  ['かつや', F, '^かつや'],
  ['てんや', F, '^てんや'],
  ['丸亀製麺', F, '丸亀製麺', 'MARUGAME'],
  ['はなまるうどん', F, 'はなまるうどん'],
  ['名代 富士そば', F, '富士そば'],
  ['小諸そば', F, '小諸そば'],
  ['ゆで太郎', F, 'ゆで太郎'],
  ['CoCo壱番屋', F, 'CoCo壱番屋', 'ココイチ', 'カレーハウスCoCo'],
  ['ゴーゴーカレー', F, 'ゴーゴーカレー'],
  ['日高屋', F, '日高屋'],
  ['幸楽苑', F, '幸楽苑'],
  ['餃子の王将', F, '餃子の王将'],
  ['大阪王将', F, '大阪王将'],
  ['リンガーハット', F, 'リンガーハット'],
  ['天下一品', F, '天下一品'],
  ['一蘭', F, '一蘭', 'ICHIRAN'],
  ['一風堂', F, '一風堂', 'IPPUDO'],
  ['来来亭', F, '来来亭'],
  ['スガキヤ', F, 'スガキヤ'],
  ['ほっともっと', F, 'ほっともっと', 'Hotto Motto'],
  ['ほっかほっか亭', F, 'ほっかほっか亭'],
  ['オリジン弁当', F, 'オリジン弁当', 'キッチンオリジン'],
  ['大戸屋', F, '大戸屋'],
  ['やよい軒', F, 'やよい軒'],
  ['崎陽軒', F, '崎陽軒'],

  // ── Family restaurants / casual dining (食費) ──
  ['ガスト', F, 'ガスト', 'gusto'],
  ['ステーキガスト', F, 'ステーキガスト'],
  ['バーミヤン', F, 'バーミヤン'],
  ['ジョナサン', F, 'ジョナサン'],
  ['夢庵', F, '夢庵'],
  ['しゃぶ葉', F, 'しゃぶ葉'],
  ['むさしの森珈琲', F, 'むさしの森珈琲'],
  ['サイゼリヤ', F, 'サイゼリヤ', 'Saizeriya'],
  ['デニーズ', F, 'デニーズ', "Denny's"],
  ['ロイヤルホスト', F, 'ロイヤルホスト', 'Royal Host'],
  ['ココス', F, 'ココス', "COCO'S"],
  ['ジョイフル', F, 'ジョイフル'],
  ['びっくりドンキー', F, 'びっくりドンキー'],
  ['ビッグボーイ', F, 'ビッグボーイ'],
  ['いきなり!ステーキ', F, 'いきなり!ステーキ', 'いきなりステーキ'],
  ['ペッパーランチ', F, 'ペッパーランチ'],
  ['ステーキ宮', F, 'ステーキ宮'],
  ['和食さと', F, '和食さと'],
  ['華屋与兵衛', F, '華屋与兵衛'],
  ['木曽路', F, '木曽路'],
  ['藍屋', F, '藍屋'],
  ['とんでん', F, 'とんでん'],
  ['すかいらーく', F, 'すかいらーく'],

  // ── Sushi / izakaya / yakiniku (食費) ──
  ['スシロー', F, 'スシロー', 'SUSHIRO'],
  ['くら寿司', F, 'くら寿司', '無添くら寿司'],
  ['はま寿司', F, 'はま寿司'],
  ['かっぱ寿司', F, 'かっぱ寿司'],
  ['魚べい', F, '魚べい'],
  ['元気寿司', F, '元気寿司'],
  ['がってん寿司', F, 'がってん寿司'],
  ['銚子丸', F, '銚子丸'],
  ['鳥貴族', F, '鳥貴族'],
  ['磯丸水産', F, '磯丸水産'],
  ['白木屋', F, '白木屋'],
  ['魚民', F, '魚民'],
  ['笑笑', F, '笑笑'],
  ['ワタミ', F, '和民', 'ミライザカ', '三代目鳥メロ', 'ワタミ'],
  ['串カツ田中', F, '串カツ田中'],
  ['塚田農場', F, '塚田農場'],
  ['庄や', F, '日本海庄や', '庄や'],
  ['テング酒場', F, 'テング酒場', '天狗'],
  ['金の蔵', F, '金の蔵'],
  ['牛角', F, '牛角'],
  ['焼肉ライク', F, '焼肉ライク'],
  ['焼肉きんぐ', F, '焼肉きんぐ'],
  ['安楽亭', F, '安楽亭'],
  ['叙々苑', F, '叙々苑'],
  ['温野菜', F, 'しゃぶしゃぶ温野菜', '温野菜'],
  ['サンマルク', F, 'サンマルクカフェ', 'ベーカリーレストランサンマルク'],

  // ── Cafes / bakery / sweets (食費) ──
  ['スターバックス', F, 'スターバックス', 'Starbucks', 'スタバ'],
  ['ドトール', F, 'ドトール', 'DOUTOR'],
  ['エクセルシオール カフェ', F, 'エクセルシオール', 'EXCELSIOR'],
  ['タリーズコーヒー', F, 'タリーズ', "TULLY'S"],
  ['コメダ珈琲店', F, 'コメダ珈琲', 'コメダ', 'KOMEDA'],
  ['カフェ・ベローチェ', F, 'ベローチェ', 'VELOCE'],
  ['プロント', F, 'プロント', 'PRONTO'],
  ['星乃珈琲店', F, '星乃珈琲'],
  ['ルノアール', F, 'ルノアール'],
  ['上島珈琲店', F, '上島珈琲'],
  ['珈琲館', F, '珈琲館'],
  ['ブルーボトルコーヒー', F, 'ブルーボトル', 'Blue Bottle'],
  ['ミスタードーナツ', F, 'ミスタードーナツ', 'ミスド', 'Mister Donut'],
  ['クリスピー・クリーム・ドーナツ', F, 'クリスピー・クリーム', 'Krispy Kreme'],
  ['ゴンチャ', F, 'ゴンチャ', 'Gong cha'],
  ['サーティワン', F, 'サーティワン', 'Baskin Robbins', '31アイスクリーム'],
  ['銀座コージーコーナー', F, 'コージーコーナー'],
  ['シャトレーゼ', F, 'シャトレーゼ'],
  ['不二家', F, '不二家'],
  ['ヴィ・ド・フランス', F, 'ヴィ・ド・フランス', 'VIE DE FRANCE'],
  ['リトルマーメイド', F, 'リトルマーメイド'],
  ['アンデルセン', F, 'アンデルセン'],
  ['神戸屋', F, '神戸屋'],
  ['ポンパドウル', F, 'ポンパドウル'],
  ['RF1', F, 'RF1', 'アールエフワン'],
  ['柿安', F, '柿安'],

  // ── Food delivery / meal services (食費) ──
  ['Uber Eats', F, 'Uber Eats', 'UberEats', 'ウーバーイーツ'],
  ['出前館', F, '出前館'],
  ['Wolt', F, 'Wolt'],
  ['menu', F, 'menu株式会社'],

  // ── Transport (交通費) ──
  ['JR東日本', T, 'JR東日本', 'えきねっと'],
  ['JR東海', T, 'JR東海', 'EX予約', 'スマートEX'],
  ['JR西日本', T, 'JR西日本', 'e5489'],
  ['JR九州', T, 'JR九州'],
  ['JR北海道', T, 'JR北海道'],
  ['JR四国', T, 'JR四国'],
  ['東京メトロ', T, '東京メトロ', 'Tokyo Metro'],
  ['都営交通', T, '都営地下鉄', '都営バス', '東京都交通局'],
  ['Osaka Metro', T, 'Osaka Metro', '大阪メトロ'],
  ['小田急電鉄', T, '小田急電鉄', '小田急線'],
  ['京王電鉄', T, '京王電鉄', '京王線'],
  ['東急電鉄', T, '東急電鉄', '東急線'],
  ['西武鉄道', T, '西武鉄道', '西武線'],
  ['東武鉄道', T, '東武鉄道', '東武線'],
  ['京急電鉄', T, '京急電鉄', '京急線', '京浜急行'],
  ['京成電鉄', T, '京成電鉄', '京成線'],
  ['相鉄', T, '相模鉄道', '相鉄線'],
  ['横浜市交通局', T, '横浜市営地下鉄', '横浜市交通局', '市営バス'],
  ['名鉄', T, '名古屋鉄道', '名鉄'],
  ['近鉄', T, '近畿日本鉄道', '近鉄'],
  ['阪急電鉄', T, '阪急電鉄', '阪急電車'],
  ['阪神電鉄', T, '阪神電気鉄道', '阪神電車'],
  ['京阪電鉄', T, '京阪電気鉄道', '京阪電車'],
  ['南海電鉄', T, '南海電気鉄道', '南海電鉄'],
  ['西鉄', T, '西日本鉄道', '西鉄'],
  ['GO', T, 'GOタクシー', 'GO株式会社', 'GO Taxi'],
  ['S.RIDE', T, 'S.RIDE'],
  ['DiDi', T, 'DiDi', 'ディディ'],
  ['日本交通', T, '日本交通'],
  ['ENEOS', T, 'ENEOS', 'エネオス'],
  ['出光', T, '出光', 'apollostation', 'アポロステーション', 'idemitsu'],
  ['コスモ石油', T, 'コスモ石油', '^COSMO'],
  ['シェル', T, '昭和シェル', '^Shell'],
  ['宇佐美', T, '宇佐美'],
  ['キグナス石油', T, 'キグナス'],
  ['タイムズ', T, 'タイムズ', 'タイムズカー', 'Times Car'],
  ['三井のリパーク', T, 'リパーク'],
  ['NPC24H', T, 'NPC24H'],
  ['NEXCO', T, 'NEXCO', 'ネクスコ', '首都高', '阪神高速'],
  ['ANA', T, 'ANA', '全日空', '全日本空輸'],
  ['JAL', T, 'JAL', '日本航空'],
  ['Peach', T, 'Peach Aviation', 'ピーチ・アビエーション'],
  ['ジェットスター', T, 'ジェットスター', 'Jetstar'],
  ['スカイマーク', T, 'スカイマーク', 'SKYMARK'],
  ['ニッポンレンタカー', T, 'ニッポンレンタカー'],
  ['トヨタレンタカー', T, 'トヨタレンタカー', 'トヨタレンタリース'],
  ['オリックスレンタカー', T, 'オリックスレンタカー'],
  ['LUUP', T, 'LUUP'],
  ['HELLO CYCLING', T, 'HELLO CYCLING', 'ハローサイクリング'],
  ['ドコモ・バイクシェア', T, 'ドコモ・バイクシェア', 'バイクシェア'],

  // ── Entertainment / leisure (娯楽) ──
  ['TOHOシネマズ', E, 'TOHOシネマズ', 'TOHO CINEMAS'],
  ['イオンシネマ', E, 'イオンシネマ'],
  ['109シネマズ', E, '109シネマズ'],
  ['ユナイテッド・シネマ', E, 'ユナイテッド・シネマ', 'ユナイテッドシネマ'],
  ['MOVIX', E, 'MOVIX'],
  ['T・ジョイ', E, 'T・ジョイ', 'Tジョイ'],
  ['シネマサンシャイン', E, 'シネマサンシャイン'],
  ['ラウンドワン', E, 'ラウンドワン', 'ROUND1'],
  ['ビッグエコー', E, 'ビッグエコー', 'BIG ECHO'],
  ['カラオケ館', E, 'カラオケ館'],
  ['カラオケまねきねこ', E, 'まねきねこ'],
  ['ジャンカラ', E, 'ジャンカラ', 'ジャンボカラオケ'],
  ['カラオケBanBan', E, 'カラオケバンバン', 'BanBan'],
  ['GiGO', E, 'GiGO', 'ギーゴ', 'セガ'],
  ['タイトーステーション', E, 'タイトーステーション', 'タイトー'],
  ['namco', E, 'namco', 'ナムコ'],
  ['快活CLUB', E, '快活CLUB', '快活クラブ'],
  ['自遊空間', E, '自遊空間'],
  ['東京ディズニーリゾート', E, '東京ディズニー', 'ディズニーランド', 'ディズニーシー', 'Tokyo Disney'],
  ['ユニバーサル・スタジオ・ジャパン', E, 'ユニバーサル・スタジオ', 'USJ'],
  ['チケットぴあ', E, 'チケットぴあ', 'ぴあ'],
  ['イープラス', E, 'イープラス'],
  ['ローチケ', E, 'ローチケ', 'ローソンチケット'],
  ['Netflix', E, 'Netflix', 'ネットフリックス'],
  ['Spotify', E, 'Spotify'],
  ['YouTube Premium', E, 'YouTube Premium', 'YouTube'],
  ['Amazon Prime', E, 'Amazon Prime', 'Prime Video', 'プライムビデオ'],
  ['U-NEXT', E, 'U-NEXT'],
  ['Hulu', E, 'Hulu'],
  ['DAZN', E, 'DAZN'],
  ['ABEMA', E, 'ABEMA'],
  ['Disney+', E, 'Disney+', 'ディズニープラス'],
  ['Nintendo', E, 'Nintendo', '任天堂', 'ニンテンドー'],
  ['PlayStation Store', E, 'PlayStation', 'PlayStation Store'],
  ['Steam', E, '^Steam', 'STEAMGAMES'],
  ['Google Play', E, 'Google Play', 'GOOGLE*'],
  ['TSUTAYA', E, 'TSUTAYA', 'ツタヤ', '蔦屋書店'],
  ['GEO', E, 'GEO', 'ゲオ'],
  ['アニメイト', E, 'アニメイト', 'animate'],
  ['ブックオフ', E, 'ブックオフ', 'BOOKOFF'],
  ['エニタイムフィットネス', E, 'エニタイムフィットネス', 'Anytime Fitness'],
  ['chocoZAP', E, 'chocoZAP', 'チョコザップ'],
  ['コナミスポーツ', E, 'コナミスポーツ'],
  ['ゴールドジム', E, 'ゴールドジム', "GOLD'S GYM"],

  // ── Books / stationery (その他) ──
  ['紀伊國屋書店', O, '紀伊國屋書店', '紀伊国屋書店'],
  ['丸善', O, '丸善', 'ジュンク堂', 'MARUZEN'],
  ['三省堂書店', O, '三省堂書店'],
  ['有隣堂', O, '有隣堂'],
  ['くまざわ書店', O, 'くまざわ書店'],
  ['未来屋書店', O, '未来屋書店'],

  // ── Online shopping / marketplaces (その他) ──
  ['Amazon', O, 'Amazon', 'アマゾン', 'AMAZON.CO.JP', 'AMZN'],
  ['楽天市場', O, '楽天市場', 'Rakuten Ichiba'],
  ['Yahoo!ショッピング', O, 'Yahoo!ショッピング', 'Yahoo!ショッピング', 'Yahooショッピング', 'LINEヤフー'],
  ['メルカリ', O, 'メルカリ', 'mercari'],
  ['Qoo10', O, 'Qoo10'],
  ['Temu', O, 'Temu'],
  ['AliExpress', O, 'AliExpress'],

  // ── Telecom / utilities / services (その他) ──
  ['NTTドコモ', O, 'ドコモ', 'docomo', 'ahamo'],
  ['au', O, 'KDDI', 'povo'],
  ['ソフトバンク', O, 'ソフトバンク', 'SoftBank', 'ワイモバイル', 'Y!mobile', 'LINEMO'],
  ['楽天モバイル', O, '楽天モバイル'],
  ['ワイヤレスゲート', O, 'ワイヤレスゲート', 'Wireless Gate'],
  ['日本郵便', O, '郵便局', '日本郵便', 'ゆうパック'],
  ['ヤマト運輸', O, 'ヤマト運輸', 'クロネコヤマト'],
  ['佐川急便', O, '佐川急便'],
  ['東京電力', O, '東京電力', 'TEPCO'],
  ['東京ガス', O, '東京ガス'],
  ['関西電力', O, '関西電力'],
  ['大阪ガス', O, '大阪ガス'],
  ['NHK', O, 'NHK', '放送受信料'],
  ['ホワイト急便', O, 'ホワイト急便'],
  ['ポニークリーニング', O, 'ポニークリーニング'],
  ['QBハウス', O, 'QB HOUSE', 'QBハウス'],
];

export const merchantCatalog: MerchantEntry[] = rows.map(([name, category, ...aliases]) => ({ name, category, aliases }));

/**
 * Generic shop-type words ("common names") used when the store is not a known chain.
 * Order matters: the first match wins, so more specific groups come first
 * (e.g. 調剤薬局 → 医療 before 薬局 → 日用品, ネットカフェ → 娯楽 before カフェ → 食費,
 * ドラッグストア → 日用品 before ストア → 食費).
 */
export const categoryKeywords: Array<[RegExp, string]> = [
  [/病院|医院|クリニック|診療所|歯科|デンタル|眼科|皮膚科|内科|外科|小児科|整形|耳鼻|婦人科|心療|メンタル|メディカル|調剤|処方|接骨院|整骨院|鍼灸|治療院|検診|健診/u, '医療'],
  [/ネットカフェ|漫画喫茶|まんが喫茶|映画|シネマ|劇場|シアター|カラオケ|ボウリング|ゲームセンター|ゲーセン|アミューズメント|遊園地|テーマパーク|水族館|動物園|美術館|博物館|ライブ|コンサート|チケット|温泉|銭湯|サウナ|スパリゾート|スーパー銭湯|健康ランド|フィットネス|スポーツクラブ|ジム$|ゴルフ|ビリヤード|ダーツ|書籍|コミック|ゲーム/u, '娯楽'],
  [/鉄道|電鉄|交通|タクシー|ハイヤー|路線バス|高速バス|観光バス|バス会社|JR|Suica|PASMO|ICOCA|新幹線|特急|乗車券|きっぷ|切符|運賃|定期券|高速|ETC|NEXCO|有料道路|駐車場|パーキング|コインパーキング|駐輪|ガソリン|給油|石油|サービスステーション|空港|航空|エアライン|フェリー|レンタカー|カーシェア|シェアサイクル/iu, '交通費'],
  [/薬局|薬店|ドラッグ|くすり|100円|百円|均一|ホームセンター|ホームズ|日用品|生活雑貨|雑貨|インテリア|家具|寝具|キッチン用品|ペット|園芸|DIY|金物|クリーニング|コインランドリー/iu, '日用品'],
  [/レストラン|食堂|定食|カフェ|cafe|café|coffee|珈琲|コーヒー|喫茶|茶房|甘味|寿司|鮨|すし|ラーメン|らーめん|拉麺|中華|餃子|そば|蕎麦|うどん|饂飩|焼肉|焼鳥|焼き鳥|やきとり|串|天ぷら|天麩羅|とんかつ|カツ|鰻|うなぎ|丼|カレー|ピザ|パスタ|イタリアン|トラットリア|ビストロ|フレンチ|バーガー|ダイナー|キッチン|グリル|ステーキ|しゃぶしゃぶ|すき焼き|お好み焼|もんじゃ|たこ焼|居酒屋|酒場|バル$|ビアホール|ベーカリー|ブーランジェリー|パン屋|パン工房|パン$|ケーキ|洋菓子|和菓子|菓子|スイーツ|ドーナツ|アイス|ジェラート|クレープ|弁当|惣菜|デリ|ファストフード|フードコート|スーパー|マーケット|マート|ストア|市場|青果|八百屋|精肉|鮮魚|豆腐|食品|フーズ|酒店|酒屋|リカー|ワイン|生協|コープ/iu, '食費'],
  [/書店|本屋|文具|文房具|ブック|電気|電機|家電|カメラ|ユニクロ|服|衣料|アパレル|洋品|靴|シューズ|眼鏡|メガネ|時計|百貨店|デパート|モール|郵便|美容|理容|ヘアサロン|ネイル|携帯|モバイル|通信/iu, 'その他'],
];

/** Payment brands and point programs that must not be read as the merchant. */
const paymentNoise = /イオン(?:カード|銀行)|WAON|セブン(?:カード|銀行)|nanaco|楽天(?:カード|ペイ|Edy|ポイント|銀行|キャッシュ)|Rakuten\s*(?:Pay|Card|Edy|Point)|PayPay(?:カード|銀行|ポイント|残高|マネー|クレジット)?|d\s*ポイント|d\s*払い|dカード|[VT]\s*ポイント|Ponta|au\s*PAY|メルペイ|ファミペイ|FamiPay|LINE\s*Pay|ゆうちょ\s*(?:Pay|デビット)|ユウチョ\s*デビット|モバイル\s*Suica|Suica|PASMO|ICOCA|nimoca|SUGOCA|manaca|TOICA|Kitaca|はやかけん|QUICPay|Apple\s*Pay|Google\s*Pay|Mastercard|VISA|JCB|AMEX|American\s*Express|Diners|クレジット|Credit|デビット|Debit/giu;

/** Same normalization used for merchant keys throughout the parser. */
export function merchantKey(value: string): string {
  return value.normalize('NFKC').replace(/\s+/g, '').replace(/[・.\-_'’`‐-―]/g, '').toLocaleLowerCase('ja-JP');
}

type CompiledAlias = { key: string; strict: boolean; ascii: boolean; length: number; merchant: MerchantEntry };

function compileAliases(merchants: MerchantEntry[]): CompiledAlias[] {
  return merchants.flatMap((merchant) => merchant.aliases.map((raw) => {
    const explicitStrict = raw.startsWith('^');
    const key = merchantKey(explicitStrict ? raw.slice(1) : raw);
    const ascii = /^[\x20-\x7e]+$/.test(key);
    const strict = explicitStrict || (ascii ? key.length <= 4 : key.length <= 2);
    return { key, strict, ascii, length: key.length, merchant };
  })).filter((alias) => alias.key.length > 0);
}

const compiledCatalog = compileAliases(merchantCatalog);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds the best catalog (or custom) merchant in the given lines.
 * Returns the merchant whose alias appears earliest; ties go to the longest alias.
 */
export function findKnownMerchant(lines: string[], extra: MerchantEntry[] = [], includeCatalog = true): MerchantEntry | undefined {
  const cleanLines = lines.map((line) => line.normalize('NFKC').replace(paymentNoise, ' '));
  const lineKeys = cleanLines.map(merchantKey);
  const joined = lineKeys.join('');
  const offsets: number[] = [];
  lineKeys.reduce((offset, key, i) => { offsets[i] = offset; return offset + key.length; }, 0);

  const aliases = includeCatalog ? (extra.length ? [...compileAliases(extra), ...compiledCatalog] : compiledCatalog) : compileAliases(extra);
  let best: { position: number; length: number; merchant: MerchantEntry } | undefined;

  for (const alias of aliases) {
    let position = -1;
    if (!alias.strict) {
      position = joined.indexOf(alias.key);
    } else if (alias.ascii) {
      const re = new RegExp(`(?<![a-z0-9])${escapeRegExp(alias.key)}(?![a-z0-9])`, 'u');
      for (let i = 0; i < cleanLines.length && position < 0; i++) {
        const spaced = cleanLines[i]!.toLocaleLowerCase('ja-JP').replace(/[・.\-_'’`]/g, '');
        if (re.test(spaced) || re.test(lineKeys[i]!)) position = offsets[i]! + Math.max(0, lineKeys[i]!.indexOf(alias.key));
      }
    } else {
      const i = lineKeys.findIndex((key) => key.startsWith(alias.key));
      if (i >= 0) position = offsets[i]!;
    }
    if (position < 0) continue;
    if (!best || position < best.position || (position === best.position && alias.length > best.length)) {
      best = { position, length: alias.length, merchant: alias.merchant };
    }
  }
  return best?.merchant;
}

/** Suggests a category from generic shop-type words in a store name. */
export function categoryFromKeywords(name: string): string | undefined {
  const value = name.normalize('NFKC');
  return categoryKeywords.find(([re]) => re.test(value))?.[1];
}

/**
 * Item words printed on receipts, used when the store itself says nothing about the category
 * (e.g. an unknown local shop). Each hit scores one point for its category.
 */
const itemKeywords: Array<[RegExp, string]> = [
  [/レギュラー|ハイオク|軽油|給油|ガソリン|駐車(?:料|場)?|入庫|出庫|乗車|運賃|乗車券|特急券|定期券|高速料金|洗車/gu, '交通費'],
  [/処方|調剤|診察|診療|初診|再診|保険点数|自己負担|薬剤|医療費|領収金額\(保険\)|検査料/gu, '医療'],
  [/入場|観覧|鑑賞|チケット|ルーム料|室料|ゲーム|プレイ料|フリータイム|コース料金|レンタル料|受講/gu, '娯楽'],
  [/洗剤|柔軟剤|ティッシュ|トイレット|キッチンペーパー|シャンプー|リンス|ボディソープ|歯ブラシ|歯磨|電池|ゴミ袋|ごみ袋|マスク|ラップ|スポンジ|ハンドソープ|生理用|おむつ|オムツ|綿棒|消臭|芳香/gu, '日用品'],
  [/弁当|おにぎり|パン|サンド|牛乳|卵|たまご|豆腐|納豆|野菜|キャベツ|トマト|玉ねぎ|肉|鶏|豚|牛|魚|刺身|寿司|米|麺|うどん|そば|ラーメン|カレー|コーヒー|珈琲|紅茶|お茶|茶|ジュース|ドリンク|ビール|酒|ワイン|菓子|チョコ|アイス|ヨーグルト|定食|ランチ|セット|ご飯|飲料|食品|惣菜/gu, '食費'],
];

/** Category from item lines; needs at least two hits and a clear winner. */
export function categoryFromText(lines: string[]): string | undefined {
  const text = lines.join('\n').normalize('NFKC');
  const scores = itemKeywords.map(([re, category]) => [category, text.match(re)?.length ?? 0] as const).sort((a, b) => b[1] - a[1]);
  const [best, second] = scores;
  if (!best || best[1] < 2 || (second && best[1] - second[1] < 2 && best[1] < second[1] * 2)) return undefined;
  return best[0];
}
