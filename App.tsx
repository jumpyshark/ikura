import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold, useFonts } from '@expo-google-fonts/outfit';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, type AlertButton, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CaptureFlow, type IncomingImage, type ReviewedCandidate } from './src/components/CaptureFlow';
import { clearSharedPayloads, useIncomingShare } from 'expo-sharing';
import { Linking, Platform } from 'react-native';
import { findLatestScreenshot } from './src/services/latestScreenshot';
import { BatchReview, selectedByDefault, type BatchRow } from './src/components/BatchReview';
import { Toast, type ToastMessage } from './src/components/Toast';
import { withSuggestedCategories, withSuggestedPayment } from './src/services/categorySuggest';
import { findDuplicates, findSimilar } from './src/services/duplicates';
import { categoryTotals, isSavable, localDate, tagsOf } from './src/services/expenseHelpers';
import { transactionLabels, type PaymentCandidate } from './src/services/payments';
import { defaultSettings, deleteExpense, insertExpense, loadExpenses, loadSettings, saveSettings, updateExpense } from './src/services/storage';
import type { AppSettings, Expense, ExpenseDraft } from './src/types/expense';
import { EntryScreen } from './src/screens/EntryScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { StatsScreen } from './src/screens/StatsScreen';
import { MonthSwitcher } from './src/ui/kit';
import { UiPrefsContext } from './src/ui/prefs';
import { color, font, space, yen } from './src/ui/theme';
import appConfig from './app.json';

type Tab = 'home' | 'add' | 'batch' | 'history' | 'stats' | 'settings';
type IconName = ComponentProps<typeof Ionicons>['name'];
const blank = (): ExpenseDraft => ({ storeName: '', date: localDate(), amount: '', category: 'その他', categories: ['その他'], paymentMethod: '未設定', note: '', sourceType: 'receipt', confidence: 1, rawText: '' });
const shortDay = (date: string) => { const [, m, d] = date.split('-').map(Number); return `${m}/${d}`; };
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const monthLabel = (key: string) => { const [y, m] = key.split('-'); return `${y}年${Number(m)}月`; };
const shiftMonth = (key: string, step: number) => { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y!, m! - 1 + step, 1)); };
const tabs: Array<[Tab, string, IconName, IconName]> = [
  ['home', 'ホーム', 'home', 'home-outline'],
  ['history', '履歴', 'receipt', 'receipt-outline'],
  ['stats', '分析', 'pie-chart', 'pie-chart-outline'],
  ['settings', '設定', 'settings', 'settings-outline'],
];

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('すべて');
  const [historyAll, setHistoryAll] = useState(true);
  const [draft, setDraft] = useState(blank());
  const [imageUri, setImageUri] = useState<string>();
  const [editingId, setEditingId] = useState<string>();
  const [toast, setToast] = useState<ToastMessage>();

  const [ready, setReady] = useState(false);
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [batch, setBatch] = useState<BatchRow[]>([]);
  const [batchEditKey, setBatchEditKey] = useState<string>();
  const [captureVisible,setCaptureVisible]=useState(false);
  const [captureEntry,setCaptureEntry]=useState<'camera'|'gallery'|'review'|'shared'>('camera');
  const [incoming,setIncoming]=useState<IncomingImage[]>([]);
  const [captureDirty,setCaptureDirty]=useState(false);
  const [captureSession,setCaptureSession]=useState(0);
  const batchSignature=useRef('');
  /** Snapshot of what the last scan produced, to tell untouched results from edited ones. */
  const scanSnapshot=useRef('');
  /** The user already chose 続ける on the 似た支出 warning for this scan, so don't warn again on save. */
  const similarAcknowledged=useRef(false);
  const [candidateKind, setCandidateKind] = useState<PaymentCandidate['kind']>('expense');
  const notify = (text: string, onAction?: () => void, actionLabel?: string) => setToast({ id: Date.now(), text, onAction, actionLabel });
  const initialize = () => Promise.all([loadExpenses(), loadSettings()]).then(([e, s]) => { setExpenses(e); setSettings(s); setReady(true); }).catch(() => Alert.alert('データを読み込めません', '保存済みデータを保護するため、再読み込みしてください。', [{text:'再試行', onPress:initialize}]));
  useEffect(() => { void initialize(); }, []);
  const monthly = useMemo(() => expenses.filter((e) => e.date.startsWith(month)), [expenses, month]);
  const filtered = useMemo(() => (historyAll ? expenses : monthly).filter((e) => (categoryFilter === 'すべて' || tagsOf(e).includes(categoryFilter)) && `${e.storeName} ${e.note} ${e.paymentMethod}`.toLowerCase().includes(query.toLowerCase())), [expenses, monthly, historyAll, query, categoryFilter]);
  const total = monthly.reduce((sum, e) => sum + Number(e.amount), 0);
  const categories = useMemo(() => categoryTotals(monthly, settings.categories), [monthly, settings.categories]);
  const hasMultiTag = monthly.some((e) => tagsOf(e).length > 1);
  const recent = useMemo(() => [...expenses].sort((a, b) => (b.createdAt ?? Number(b.id)) - (a.createdAt ?? Number(a.id))).slice(0, 6), [expenses]);
  const duplicateKeys = useMemo(() => new Set(batch.filter((row) => findDuplicates(row.draft, expenses).length).map((row) => row.key)), [batch, expenses]);

  const refreshExpenses = async () => setExpenses(await loadExpenses());
  const resetForm = () => { setDraft(blank()); setImageUri(undefined); setEditingId(undefined); setBatch([]); setBatchEditKey(undefined); setCandidateKind('expense');setCaptureVisible(false);setCaptureSession(n=>n+1);batchSignature.current='';scanSnapshot.current='';similarAcknowledged.current=false; };
  const cancelCapture = () => { if(saving)return;
    if(!batch.length && !captureDirty && !draft.storeName && !draft.amount && !draft.rawText) { resetForm(); setTab('home'); return; }
    Alert.alert('未保存の内容を破棄しますか？','画像と入力内容が消えます。保存済みの支出は残ります。',[{text:'戻る',style:'cancel'},{text:'破棄する',style:'destructive',onPress:()=>{busy.current=false;resetForm();setTab('home');}}]); };
  const chooseImage = (camera:boolean) => {if(!busy.current) {setCaptureEntry(imageUri?'review':camera?'camera':'gallery');setCaptureVisible(true);}};
  const openCamera = () => { if(!busy.current) { setCaptureEntry('camera'); setCaptureVisible(true); } };
  const openGallery = () => { if(!busy.current) { setCaptureEntry('gallery'); setCaptureVisible(true); } };
  /** Read images handed in from outside (share sheet, 最新スクショ) in a fresh capture session. */
  const openIncoming = (images: IncomingImage[]) => {
    if (!images.length || busy.current) return;
    setIncoming(images); setCaptureEntry('shared'); setCaptureSession((n) => n + 1); setCaptureVisible(true);
  };
  const [findingShot, setFindingShot] = useState(false);
  const openLatestScreenshot = async () => {
    if (busy.current || findingShot) return;
    setFindingShot(true);
    try {
      const result = await findLatestScreenshot();
      if (result.status === 'found') { const t = result.shot.createdAt ? new Date(result.shot.createdAt) : undefined; if (t) notify(`${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')} のスクショを読み取ります`); openIncoming([{ uri: result.shot.uri, fileName: result.shot.fileName, width: result.shot.width, height: result.shot.height }]); }
      else if (result.status === 'denied') Alert.alert('写真へのアクセスが必要です', '最新のスクリーンショットを探すには、写真へのアクセスを許可してください。', [{ text: '戻る', style: 'cancel' }, { text: '設定を開く', onPress: () => void Linking.openSettings() }]);
      else if (result.status === 'none') Alert.alert('スクリーンショットが見つかりません', '最近の写真にスクリーンショットがありませんでした。「画像」から選んでください。');
    } catch { Alert.alert('スクリーンショットを読み込めませんでした', '「画像」から選んでください。'); }
    finally { setFindingShot(false); }
  };
  // Images shared to ikura from another app (Share › ikura). Payloads are cleared once handed over.
  const { resolvedSharedPayloads } = useIncomingShare();
  useEffect(() => {
    if (!ready) return;
    const images = resolvedSharedPayloads.flatMap((p) => p.contentType === 'image' && p.contentUri ? [{ uri: p.contentUri, fileName: p.originalName, mimeType: p.contentMimeType }] : []);
    if (!images.length) return;
    clearSharedPayloads();
    openIncoming(images);
  }, [resolvedSharedPayloads, ready]);
  const snapshotOf=(d:ExpenseDraft,rows:BatchRow[])=>JSON.stringify([d.storeName,d.date,d.amount,d.categories,d.paymentMethod,d.note,rows.map(r=>[r.selected,r.draft.storeName,r.draft.date,r.draft.amount,r.draft.categories,r.draft.paymentMethod])]);
  const acceptImages=(rows:ReviewedCandidate[],signature:string)=>{
    if(signature===batchSignature.current) {setCaptureVisible(false);setTab(batch.length?'batch':'add');return;}
    const drafts=rows.map(row=>learned(row.draft));
    const accept=(acknowledged:boolean)=>{
      const first=rows[0];if(!first)return;
      batchSignature.current=signature;similarAcknowledged.current=acknowledged;setEditingId(undefined);setCaptureVisible(false);
      if(rows.length===1) {setBatch([]);setBatchEditKey(undefined);setDraft(drafts[0]!);setImageUri(first.imageUri);setCandidateKind(first.kind);setTab('add');scanSnapshot.current=snapshotOf(drafts[0]!,[]);}
      else {const next=rows.map((row,i)=>({key:`${signature}#${i}`,draft:drafts[i]!,kind:row.kind,imageUri:row.imageUri,selected:selectedByDefault(row.kind)}));setBatch(next);setBatchEditKey(undefined);setImageUri(undefined);setTab('batch');scanSnapshot.current=snapshotOf(draft,next);}
    };
    // Unsaved work only counts if the user changed it: an untouched earlier scan is simply replaced.
    const hasContent=Boolean(batch.length || draft.rawText || draft.storeName || draft.amount);
    const edited=hasContent && snapshotOf(draft,batch)!==scanSnapshot.current;
    const similar=drafts.flatMap(d=>findSimilar(d,expenses).slice(0,1).map(m=>({d,m}))).slice(0,3);
    if(!similar.length && !edited) { accept(false); return; }
    const lines=[
      ...similar.map(({m})=>`・${shortDay(m.item.date)} ${m.item.storeName} ${yen(Number(m.item.amount))}（${m.reason}）`),
      edited ? `${similar.length?'\n':''}入力中の内容は、この読み取り結果に置き換わります。` : '',
    ].filter(Boolean);
    Alert.alert(similar.length?'似た支出がすでに保存されています':'入力中の内容を置き換えますか？', (similar.length?'同じ支出を二重に記録していないか確認してください。\n\n':'')+lines.join('\n'), [
      {text:'やめる',style:'cancel',onPress:()=>{ if(!hasContent) resetForm(); else setCaptureVisible(false); }},
      {text:'続ける',onPress:()=>accept(similar.length>0)},
    ]);
  };
  const withTags=(d:ExpenseDraft):ExpenseDraft=>({...d,categories:tagsOf(d),category:tagsOf(d)[0]!});
  const clean=(d:ExpenseDraft):ExpenseDraft=>({...withTags(d),dateGuessed:undefined,categoryTouched:undefined,categorySource:undefined,paymentTouched:undefined,paymentSource:undefined});
  const learned=(d:ExpenseDraft)=>withSuggestedPayment(withSuggestedCategories(withTags(d),expenses,settings.categories,true),expenses,settings.defaultPaymentMethod);
  const afterSave=async(message:string)=>{ await refreshExpenses(); resetForm(); setQuery(''); setCategoryFilter('すべて'); setHistoryAll(true); setTab('home'); notify(message); };
  const submit = async (confirmed = false) => {
    if (busy.current || !ready) return;
    if (batchEditKey) { setBatch(rows=>rows.map(row=>row.key===batchEditKey?{...row,draft,selected:true}:row)); setBatchEditKey(undefined); setDraft(blank()); setImageUri(undefined); setTab('batch'); return; }
    if (!isSavable(draft)) return Alert.alert('入力確認', '店舗名、日付、0円より大きい金額を入力してください。');
    if (!confirmed) {
      const matches=similarAcknowledged.current?[]:findDuplicates(draft,expenses,editingId);
      if(matches.length || candidateKind !== 'expense') {
        Alert.alert('保存前の確認', [candidateKind!=='expense' ? `取引種別：${transactionLabels[candidateKind]}。支出として保存しますか？` : '', ...matches.slice(0,3).map(m=>`${m.reason}\n${m.item.date} ${m.item.storeName} ${yen(Number(m.item.amount))}`)].filter(Boolean).join('\n\n'), [{text:'戻る',style:'cancel'},{text:'支出として保存',onPress:()=>void submit(true)}]);
        return;
      }
    }
    const captured=Boolean(batchSignature.current);
    const item: Expense = { ...clean(draft), id: editingId ?? Date.now().toString(), imageUri:captured?undefined:imageUri };
    busy.current = true; setSaving(true);
    try { editingId ? await updateExpense(item) : await insertExpense(item); setMonth(item.date.slice(0, 7)); await afterSave(`${editingId?'変更を保存しました':'保存しました'}：${item.storeName} ${yen(Number(item.amount))}`); }
    catch { Alert.alert('保存できませんでした', '入力内容は残っています。もう一度保存してください。'); }
    finally { busy.current = false; setSaving(false); }
  };
  const saveBatch = (mode?: 'clean'|'all') => {
    if (busy.current) return;
    const chosen = batch.filter((row) => row.selected);
    const invalid = chosen.filter((row) => !isSavable(row.draft));
    const duplicates = similarAcknowledged.current ? [] : chosen.filter((row) => duplicateKeys.has(row.key) && isSavable(row.draft));
    const nonPurchase = chosen.filter((row) => row.kind !== 'expense' && isSavable(row.draft));
    if (!mode && (invalid.length || duplicates.length || nonPurchase.length)) {
      const lines = [
        invalid.length ? `${invalid.length}件は店舗名か金額が未入力のため保存できません。` : '',
        duplicates.length ? `${duplicates.length}件は保存済みの支出と重複の可能性があります。` : '',
        nonPurchase.length ? `${nonPurchase.length}件は購入以外（${[...new Set(nonPurchase.map((r) => transactionLabels[r.kind]))].join('・')}）の可能性があります。` : '',
      ].filter(Boolean);
      const buttons: AlertButton[] = [{ text: '戻る', style: 'cancel' }];
      const clean = chosen.length - invalid.length - duplicates.length;
      if (clean > 0 && duplicates.length) buttons.push({ text: `重複を除いて${clean}件保存`, onPress: () => saveBatch('clean') });
      if (chosen.length - invalid.length > 0) buttons.push({ text: `${chosen.length - invalid.length}件を保存`, onPress: () => saveBatch('all') });
      Alert.alert('保存前の確認', lines.join('\n\n'), buttons);
      return;
    }
    const rows = chosen.filter((row) => isSavable(row.draft) && (mode !== 'clean' || !duplicateKeys.has(row.key)));
    void (async () => {
      busy.current = true; setSaving(true);
      const base = Date.now();
      try {
        for (const [i, row] of rows.entries()) await insertExpense({ ...clean(row.draft), id: String(base + i), createdAt: base + i, imageUri: undefined });
        const skipped = batch.length - rows.length;
        if (rows[0]) setMonth(rows[0].draft.date.slice(0, 7));
        await afterSave(`${rows.length}件保存しました${skipped ? `（${skipped}件は保存せず）` : ''}`);
      } catch { await refreshExpenses(); Alert.alert('一部を保存できませんでした', '履歴を確認してから、残りをもう一度保存してください。'); }
      finally { busy.current = false; setSaving(false); }
    })();
  };
  const editBatchRow = (key: string) => { const row = batch.find((r) => r.key === key); if (!row) return; setDraft(row.draft); setImageUri(row.imageUri); setCandidateKind(row.kind); setBatchEditKey(key); setTab('add'); };
  const backToBatch = () => { setBatchEditKey(undefined); setDraft(blank()); setImageUri(undefined); setTab('batch'); };
  const edit = (item: Expense) => {
    const open=()=>{resetForm();setDraft({...withTags(item),categoryTouched:true,paymentTouched:true});setImageUri(item.imageUri);setEditingId(item.id);setTab('add');};
    if(captureDirty || batch.length || draft.storeName || draft.amount) Alert.alert('現在の未保存の作業を破棄しますか？','この支出の編集画面を開きます。',[{text:'戻る',style:'cancel'},{text:'破棄して編集',style:'destructive',onPress:open}]); else open();
  };
  const confirmRemove = (item: Expense) => Alert.alert(`${item.storeName}（${yen(Number(item.amount))}）を削除しますか？`, '削除後すぐなら元に戻せます。', [{ text: '戻る', style: 'cancel' }, { text: '削除', style: 'destructive', onPress: () => { if (editingId === item.id) { resetForm(); setTab('history'); } void remove(item); } }]);
  const remove = async (item: Expense) => {
    if (busy.current) return; busy.current = true;
    try { await deleteExpense(item.id); await refreshExpenses(); notify(`削除しました：${item.storeName}`, () => void insertExpense(item, true).then(refreshExpenses).catch(() => Alert.alert('元に戻せませんでした'))); }
    catch { Alert.alert('削除できませんでした'); } finally { busy.current = false; }
  };
  const updateSettings = async (next: AppSettings) => { try { await saveSettings(next); setSettings(next); } catch { Alert.alert('設定を保存できませんでした'); } };

  const [fontsLoaded] = useFonts({ Outfit_600SemiBold, Outfit_700Bold, Outfit_800ExtraBold });
  const scroller = useRef<ScrollView>(null);
  useEffect(() => { scroller.current?.scrollTo({ y: 0, animated: false }); }, [tab, batchEditKey]);
  if (!ready || !fontsLoaded) return <SafeAreaProvider><SafeAreaView style={[s.safe, s.center]}><ActivityIndicator color={color.ikura} /></SafeAreaView></SafeAreaProvider>;
  const showMonth = tab === 'home' || tab === 'stats';
  const openManual = () => { if (busy.current) return; resetForm(); setDraft(withSuggestedPayment(blank(), expenses, settings.defaultPaymentMethod)); setTab('add'); };
  const labels = Boolean(settings.showButtonLabels);
  return <UiPrefsContext.Provider value={{ showButtonLabels: labels }}><SafeAreaProvider><SafeAreaView style={s.safe} edges={['top','left','right']}><StatusBar style="dark" />
    <View style={s.header}>
      <View style={s.brand}><View style={s.roe}><View style={s.roeShine} /></View><Text style={s.wordmark}>ikura</Text></View>
      {showMonth && <MonthSwitcher label={monthLabel(month)} onPrev={() => setMonth(shiftMonth(month, -1))} onNext={() => setMonth(shiftMonth(month, 1))} />}
    </View>
    {/* Content area ends at the tab bar, so the pill and toast sit above it on every device (incl. the iPhone home-indicator inset). */}
    <View style={s.content}>
    <ScrollView ref={scroller} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      {tab !== 'batch' && tab !== 'add' && batch.length > 0 && <Pressable accessibilityRole="button" style={s.resume} onPress={backToBatch}><Ionicons name="documents-outline" size={18} color={color.ikuraDeep}/><Text style={s.resumeText}>未保存の読み取り結果 {batch.length}件</Text><Ionicons name="chevron-forward" size={16} color={color.ikuraDeep}/></Pressable>}
      {tab === 'home' && <HomeScreen monthNumber={Number(month.slice(5))} total={total} budget={settings.monthlyBudget} count={monthly.length} categories={categories} multiTag={hasMultiTag} recent={recent} edit={edit} remove={confirmRemove} />}
      {tab === 'add' && <EntryScreen draft={draft} setDraft={setDraft} imageUri={imageUri} saving={saving} editing={Boolean(editingId)} batchPosition={batchEditKey ? { index: batch.findIndex((r) => r.key === batchEditKey) + 1, total: batch.length } : undefined} kind={candidateKind} categories={settings.categories} history={expenses} defaultPayment={settings.defaultPaymentMethod} developerMode={Boolean(settings.developerMode)} chooseImage={chooseImage} submit={()=>void submit()} cancel={batchEditKey ? backToBatch : editingId ? () => { resetForm(); setTab('history'); } : cancelCapture} remove={editingId ? () => { const item = expenses.find((e) => e.id === editingId); if (item) confirmRemove(item); } : undefined} />}
      {tab === 'batch' && <BatchReview rows={batch} duplicateKeys={duplicateKeys} saving={saving} onToggle={(key) => setBatch((rows) => rows.map((r) => r.key === key ? { ...r, selected: !r.selected } : r))} onToggleAll={(selected) => setBatch((rows) => rows.map((r) => ({ ...r, selected })))} onEdit={editBatchRow} onSave={() => saveBatch()} onDiscard={cancelCapture} />}
      {tab === 'history' && <HistoryScreen all={historyAll} setAll={setHistoryAll} monthText={monthLabel(month)} prevMonth={() => setMonth(shiftMonth(month, -1))} nextMonth={() => setMonth(shiftMonth(month, 1))} query={query} setQuery={setQuery} filter={categoryFilter} setFilter={setCategoryFilter} categories={settings.categories} items={filtered} edit={edit} remove={confirmRemove} />}
      {tab === 'stats' && <StatsScreen month={month} monthly={monthly} total={total} budget={settings.monthlyBudget} categories={categories} multiTag={hasMultiTag} />}
      {tab === 'settings' && <SettingsScreen settings={settings} update={updateSettings} version={appConfig.expo.version} />}
    </ScrollView>
    {(tab === 'home' || tab === 'history') && <View style={s.dock} pointerEvents="box-none">
      <View style={s.pill}>
        <Pressable accessibilityRole="button" accessibilityLabel="手入力で追加" style={({ pressed }) => [s.pillItem, pressed && s.pillPressed]} onPress={openManual}><Ionicons name="create-outline" size={labels ? 19 : 22} color={color.ink} />{labels && <Text style={s.pillText}>手入力</Text>}</Pressable>
        <View style={s.pillDivider} />
        <Pressable accessibilityRole="button" accessibilityLabel="写真を選択" style={({ pressed }) => [s.pillItem, pressed && s.pillPressed]} onPress={openGallery}><Ionicons name="images-outline" size={labels ? 19 : 22} color={color.ink} />{labels && <Text style={s.pillText}>画像</Text>}</Pressable>
        {Platform.OS !== 'web' && <><View style={s.pillDivider} /><Pressable accessibilityRole="button" accessibilityLabel="最新のスクリーンショットを読み取る" disabled={findingShot} style={({ pressed }) => [s.pillItem, pressed && s.pillPressed, findingShot && { opacity: 0.4 }]} onPress={() => void openLatestScreenshot()}><Ionicons name="phone-portrait-outline" size={labels ? 19 : 22} color={color.ink} />{labels && <Text style={s.pillText}>最新スクショ</Text>}</Pressable></>}
        <Pressable accessibilityRole="button" accessibilityLabel="カメラで撮影" style={({ pressed }) => [s.pillCamera, pressed && { backgroundColor: color.ikuraDeep }]} onPress={openCamera}><Ionicons name="camera" size={labels ? 20 : 24} color="white" />{labels && <Text style={[s.pillText, { color: 'white' }]}>撮影</Text>}</Pressable>
      </View>
    </View>}
    <Toast toast={toast} onHide={() => setToast(undefined)} />
    </View>
    <SafeAreaView style={s.navSafe} edges={['bottom']}><View style={s.nav}>
      {tabs.map(([key, label, active, idle]) => { const on = tab === key; return <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} style={s.navItem} onPress={() => { if(busy.current) return; setTab(key); }}>
        <Ionicons name={on ? active : idle} size={23} color={on ? color.ikura : color.muted} />
        <Text style={[s.navText, on && s.navTextOn]}>{label}</Text>
      </Pressable>; })}
    </View></SafeAreaView>
    <CaptureFlow key={captureSession} visible={captureVisible} entry={captureEntry} incoming={incoming} focusUri={imageUri} onClose={()=>setCaptureVisible(false)} onDiscard={resetForm} onComplete={acceptImages} onDirty={setCaptureDirty}/>
  </SafeAreaView></SafeAreaProvider></UiPrefsContext.Provider>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: color.page },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.md, minHeight: 52 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  roe: { width: 16, height: 16, borderRadius: 8, backgroundColor: color.ikura },
  roeShine: { position: 'absolute', top: 3, left: 4, width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.8)' },
  wordmark: { fontFamily: font.displayHeavy, fontSize: 26, color: color.ink, letterSpacing: -0.8 },
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: space.lg, paddingBottom: 96 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.ikuraSoft, padding: 12, borderRadius: 14, marginBottom: space.md },
  resumeText: { flex: 1, color: color.ikuraDeep, fontWeight: '800' },
  content: { flex: 1 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: space.md, alignItems: 'flex-end', paddingRight: space.lg, zIndex: 50 },
  pill: { flexDirection: 'row', alignItems: 'center', backgroundColor: color.surface, borderRadius: 30, padding: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: color.line, shadowColor: '#3A1A10', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.16, shadowRadius: 14, elevation: 6 },
  pillItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, height: 46, minWidth: 50, paddingHorizontal: 13, borderRadius: 23 },
  pillPressed: { backgroundColor: color.sunken },
  pillDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: color.line },
  pillCamera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 46, minWidth: 64, paddingHorizontal: 18, borderRadius: 23, backgroundColor: color.ikura, marginLeft: 4 },
  pillText: { fontSize: 13, fontWeight: '800', color: color.ink },
  navSafe: { backgroundColor: color.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  nav: { flexDirection: 'row' },
  navItem: { flex: 1, alignItems: 'center', paddingTop: 8, paddingBottom: 6, gap: 2 },
  navText: { fontSize: 10, color: color.muted, fontWeight: '700' },
  navTextOn: { color: color.ink },
});
