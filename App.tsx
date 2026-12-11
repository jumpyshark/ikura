import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, type AlertButton, Image, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CaptureFlow, type ReviewedCandidate } from './src/components/CaptureFlow';
import { BatchReview, selectedByDefault, type BatchRow } from './src/components/BatchReview';
import { DateField } from './src/components/DateField';
import { Toast, type ToastMessage } from './src/components/Toast';
import { findDuplicates } from './src/services/duplicates';
import { categoryTotals, commonPaymentMethods, GUESSED_DATE_WARNING, isSavable, localDate, tagsOf, toggleTag, warningsFor } from './src/services/expenseHelpers';
import { transactionLabels, type PaymentCandidate } from './src/services/payments';
import { defaultSettings, deleteExpense, insertExpense, loadExpenses, loadSettings, saveSettings, updateExpense } from './src/services/storage';
import type { AppSettings, Expense, ExpenseDraft } from './src/types/expense';

type Tab = 'home' | 'add' | 'batch' | 'history' | 'stats' | 'settings';
const blank = (): ExpenseDraft => ({ storeName: '', date: localDate(), amount: '', category: 'その他', categories: ['その他'], paymentMethod: '未設定', note: '', sourceType: 'receipt', confidence: 1, rawText: '' });
const yen = (n: number) => `¥${Math.round(n).toLocaleString('ja-JP')}`;
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const monthLabel = (key: string) => { const [y, m] = key.split('-'); return `${y}年${Number(m)}月`; };
const shiftMonth = (key: string, step: number) => { const [y, m] = key.split('-').map(Number); return monthKey(new Date(y!, m! - 1 + step, 1)); };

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
  const [newCategory, setNewCategory] = useState('');
  const [toast, setToast] = useState<ToastMessage>();

  const [ready, setReady] = useState(false);
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [batch, setBatch] = useState<BatchRow[]>([]);
  const [batchEditKey, setBatchEditKey] = useState<string>();
  const [captureVisible,setCaptureVisible]=useState(false);
  const [captureEntry,setCaptureEntry]=useState<'camera'|'gallery'|'review'>('camera');
  const [captureDirty,setCaptureDirty]=useState(false);
  const [captureSession,setCaptureSession]=useState(0);
  const batchSignature=useRef('');
  const [candidateKind, setCandidateKind] = useState<PaymentCandidate['kind']>('expense');
  const notify = (text: string, onAction?: () => void, actionLabel?: string) => setToast({ id: Date.now(), text, onAction, actionLabel });
  const initialize = () => Promise.all([loadExpenses(), loadSettings()]).then(([e, s]) => { setExpenses(e); setSettings(s); setReady(true); }).catch(() => Alert.alert('データを読み込めません', '保存済みデータを保護するため、再読み込みしてください。', [{text:'再試行', onPress:initialize}]));
  useEffect(() => { void initialize(); }, []);
  const monthly = useMemo(() => expenses.filter((e) => e.date.startsWith(month)), [expenses, month]);
  const filtered = useMemo(() => (historyAll ? expenses : monthly).filter((e) => (categoryFilter === 'すべて' || tagsOf(e).includes(categoryFilter)) && `${e.storeName} ${e.note} ${e.paymentMethod}`.toLowerCase().includes(query.toLowerCase())), [expenses, monthly, historyAll, query, categoryFilter]);
  const total = monthly.reduce((sum, e) => sum + Number(e.amount), 0);
  const categories = useMemo(() => categoryTotals(monthly, settings.categories), [monthly, settings.categories]);
  const hasMultiTag = monthly.some((e) => tagsOf(e).length > 1);
  const recent = useMemo(() => [...expenses].sort((a, b) => (b.createdAt ?? Number(b.id)) - (a.createdAt ?? Number(a.id))).slice(0, 3), [expenses]);
  const duplicateKeys = useMemo(() => new Set(batch.filter((row) => findDuplicates(row.draft, expenses).length).map((row) => row.key)), [batch, expenses]);

  const refreshExpenses = async () => setExpenses(await loadExpenses());
  const resetForm = () => { setDraft(blank()); setImageUri(undefined); setEditingId(undefined); setBatch([]); setBatchEditKey(undefined); setCandidateKind('expense');setCaptureVisible(false);setCaptureSession(n=>n+1);batchSignature.current=''; };
  const cancelCapture = () => { if(saving)return;
    if(!batch.length && !captureDirty && !draft.storeName && !draft.amount && !draft.rawText) { resetForm(); setTab('home'); return; }
    Alert.alert('未保存の内容を破棄しますか？','画像と入力内容が消えます。保存済みの支出は残ります。',[{text:'戻る',style:'cancel'},{text:'破棄する',style:'destructive',onPress:()=>{busy.current=false;resetForm();setTab('home');}}]); };
  const chooseImage = (camera:boolean) => {if(!busy.current) {setCaptureEntry(imageUri?'review':camera?'camera':'gallery');setCaptureVisible(true);}};
  const openCamera = () => { if(!busy.current) { setCaptureEntry('camera'); setCaptureVisible(true); } };
  const openGallery = () => { if(!busy.current) { setCaptureEntry('gallery'); setCaptureVisible(true); } };
  const acceptImages=(rows:ReviewedCandidate[],signature:string)=>{
    if(signature===batchSignature.current) {setCaptureVisible(false);setTab(batch.length?'batch':'add');return;}
    const accept=()=>{
      const first=rows[0];if(!first)return;
      batchSignature.current=signature;setEditingId(undefined);setCaptureVisible(false);
      if(rows.length===1) {setBatch([]);setBatchEditKey(undefined);setDraft(withTags(first.draft));setImageUri(first.imageUri);setCandidateKind(first.kind);setTab('add');}
      else {setBatch(rows.map((row,i)=>({key:`${signature}#${i}`,draft:withTags(row.draft),kind:row.kind,imageUri:row.imageUri,selected:selectedByDefault(row.kind)})));setBatchEditKey(undefined);setImageUri(undefined);setTab('batch');}
    };
    if(batch.length || draft.rawText || draft.storeName || draft.amount) Alert.alert('読み取り結果を更新しますか？','現在の未保存の入力内容が新しい読み取り結果に置き換わります。',[{text:'戻る',style:'cancel'},{text:'更新する',onPress:accept}]);
    else accept();
  };
  const withTags=(d:ExpenseDraft):ExpenseDraft=>({...d,categories:tagsOf(d),category:tagsOf(d)[0]!});
  const afterSave=async(message:string)=>{ await refreshExpenses(); resetForm(); setQuery(''); setCategoryFilter('すべて'); setHistoryAll(true); setTab('home'); notify(message); };
  const submit = async (confirmed = false) => {
    if (busy.current || !ready) return;
    if (batchEditKey) { setBatch(rows=>rows.map(row=>row.key===batchEditKey?{...row,draft,selected:true}:row)); setBatchEditKey(undefined); setDraft(blank()); setImageUri(undefined); setTab('batch'); return; }
    if (!isSavable(draft)) return Alert.alert('入力確認', '店舗名、日付、0円より大きい金額を入力してください。');
    if (!confirmed) {
      const matches=findDuplicates(draft,expenses,editingId);
      if(matches.length || candidateKind !== 'expense') {
        Alert.alert('保存前の確認', [candidateKind!=='expense' ? `取引種別：${transactionLabels[candidateKind]}。支出として保存しますか？` : '', ...matches.slice(0,3).map(m=>`${m.reason}\n${m.item.date} ${m.item.storeName} ${yen(Number(m.item.amount))}`)].filter(Boolean).join('\n\n'), [{text:'戻る',style:'cancel'},{text:'支出として保存',onPress:()=>void submit(true)}]);
        return;
      }
    }
    const captured=Boolean(batchSignature.current);
    const item: Expense = { ...withTags(draft), dateGuessed: undefined, id: editingId ?? Date.now().toString(), imageUri:captured?undefined:imageUri };
    busy.current = true; setSaving(true);
    try { editingId ? await updateExpense(item) : await insertExpense(item); setMonth(item.date.slice(0, 7)); await afterSave(`${editingId?'変更を保存しました':'保存しました'}：${item.storeName} ${yen(Number(item.amount))}`); }
    catch { Alert.alert('保存できませんでした', '入力内容は残っています。もう一度保存してください。'); }
    finally { busy.current = false; setSaving(false); }
  };
  const saveBatch = (mode?: 'clean'|'all') => {
    if (busy.current) return;
    const chosen = batch.filter((row) => row.selected);
    const invalid = chosen.filter((row) => !isSavable(row.draft));
    const duplicates = chosen.filter((row) => duplicateKeys.has(row.key) && isSavable(row.draft));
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
        for (const [i, row] of rows.entries()) await insertExpense({ ...withTags(row.draft), dateGuessed: undefined, id: String(base + i), createdAt: base + i, imageUri: undefined });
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
    const open=()=>{resetForm();setDraft(withTags(item));setImageUri(item.imageUri);setEditingId(item.id);setTab('add');};
    if(captureDirty || batch.length || draft.storeName || draft.amount) Alert.alert('現在の未保存の作業を破棄しますか？','この支出の編集画面を開きます。',[{text:'戻る',style:'cancel'},{text:'破棄して編集',style:'destructive',onPress:open}]); else open();
  };
  const remove = async (item: Expense) => {
    if (busy.current) return; busy.current = true;
    try { await deleteExpense(item.id); await refreshExpenses(); notify(`削除しました：${item.storeName}`, () => void insertExpense(item, true).then(refreshExpenses).catch(() => Alert.alert('元に戻せませんでした'))); }
    catch { Alert.alert('削除できませんでした'); } finally { busy.current = false; }
  };
  const updateSettings = async (next: AppSettings) => { try { await saveSettings(next); setSettings(next); } catch { Alert.alert('設定を保存できませんでした'); } };

  if (!ready) return <SafeAreaProvider><SafeAreaView style={s.safe}><ActivityIndicator /><Text>保存済みデータを読み込み中…</Text></SafeAreaView></SafeAreaProvider>;
  return <SafeAreaProvider><SafeAreaView style={s.safe} edges={['top','left','right']}><StatusBar style="dark" />
    <View style={s.header}>
      <Text style={s.logo}>ReceiptLog</Text>
      <View style={s.headerBadge}>
        <Text style={s.headerBadgeText}>家計簿</Text>
      </View>
    </View>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      {tab !== 'batch' && tab !== 'add' && batch.length > 0 && <Pressable accessibilityRole="button" style={s.resume} onPress={backToBatch}><Ionicons name="documents-outline" size={20} color={colors.softGreenText}/><Text style={s.resumeText}>未保存の読み取り結果 {batch.length}件</Text><Ionicons name="chevron-forward" size={18} color={colors.softGreenText}/></Pressable>}
      {tab === 'home' && <Home month={month} setMonth={setMonth} total={total} budget={settings.monthlyBudget} count={monthly.length} categories={categories} multiTag={hasMultiTag} recent={recent} setTab={setTab} edit={edit} />}
      {tab === 'add' && <Add draft={draft} setDraft={setDraft} imageUri={imageUri} saving={saving} editing={Boolean(editingId)} batchPosition={batchEditKey ? { index: batch.findIndex((r) => r.key === batchEditKey) + 1, total: batch.length } : undefined} kind={candidateKind} categories={settings.categories} developerMode={Boolean(settings.developerMode)} chooseImage={chooseImage} submit={()=>void submit()} cancel={batchEditKey ? backToBatch : editingId ? () => { resetForm(); setTab('history'); } : cancelCapture} />}
      {tab === 'batch' && <BatchReview rows={batch} duplicateKeys={duplicateKeys} saving={saving} onToggle={(key) => setBatch((rows) => rows.map((r) => r.key === key ? { ...r, selected: !r.selected } : r))} onToggleAll={(selected) => setBatch((rows) => rows.map((r) => ({ ...r, selected })))} onEdit={editBatchRow} onSave={() => saveBatch()} onDiscard={cancelCapture} />}
      {tab === 'history' && <History month={month} setMonth={setMonth} all={historyAll} setAll={setHistoryAll} query={query} setQuery={setQuery} filter={categoryFilter} setFilter={setCategoryFilter} categories={settings.categories} items={filtered} edit={edit} remove={(item)=>void remove(item)} />}
      {tab === 'stats' && <Stats month={month} setMonth={setMonth} total={total} categories={categories} multiTag={hasMultiTag} />}
      {tab === 'settings' && <Settings settings={settings} update={updateSettings} newCategory={newCategory} setNewCategory={setNewCategory} />}
    </ScrollView>
    {tab !== 'add' && tab !== 'batch' && <View style={s.fabContainer} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="カメラで撮影" style={s.fabButton} onPress={openCamera}>
        <Ionicons name="camera" size={26} color="white" />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="写真を選択" style={[s.fabButton, s.fabGallery]} onPress={openGallery}>
        <Ionicons name="images-outline" size={24} color={colors.primary} />
      </Pressable>
    </View>}
    <Toast toast={toast} onHide={() => setToast(undefined)} />
    <SafeAreaView style={s.navSafe} edges={['bottom']}><View style={s.nav}>{([['home','ホーム'],['history','履歴'],['stats','分析'],['settings','設定']] as [Tab,string][]).map(([key,label]) => <Pressable key={key} style={s.navItem} onPress={() => { if(busy.current) return; setTab(key); }}><Text style={[s.navText, tab === key && s.navActive]}>{label}</Text>{tab===key&&<View style={s.navDot}/>}</Pressable>)}</View></SafeAreaView>
    <CaptureFlow key={captureSession} visible={captureVisible} entry={captureEntry} focusUri={imageUri} onClose={()=>setCaptureVisible(false)} onDiscard={resetForm} onComplete={acceptImages} aiEnabled={settings.aiFallbackEnabled} onDirty={setCaptureDirty}/>
  </SafeAreaView></SafeAreaProvider>;
}

function Home({ month, setMonth, total, budget, count, categories, multiTag, recent, setTab, edit }: { month:string; setMonth:(m:string)=>void; total:number; budget:number; count:number; categories:{name:string;value:number}[]; multiTag:boolean; recent:Expense[]; setTab:(t:Tab)=>void; edit:(e:Expense)=>void }) {
  const left = budget - total, ratio = budget ? Math.min(total / budget, 1) : 0;
  return <><MonthNav month={month} setMonth={setMonth}/><Text style={s.eyebrow}>{monthLabel(month)}の概要</Text><View style={s.hero}><Text style={s.heroTag}>今月の支出合計</Text><Text style={s.heroAmount}>{yen(total)}</Text><Text style={s.heroMeta}>{count}件の取引 · 予算残り {yen(left)}</Text><View style={s.progress}><View style={[s.progressFill,{width:`${Math.min(ratio*100, 100)}%`}]} /></View></View>
    <View style={s.quickRow}><Quick label="手入力で追加" onPress={()=>setTab('add')} secondary/><Quick label="履歴を見る" onPress={()=>setTab('history')} secondary/></View>
    <Title text="カテゴリ別" />
    <View style={s.card}>
      {categories.length ? categories.slice(0,5).map((x)=><Bar key={x.name} {...x} max={total}/>) : <Empty text="この月の支出はまだありません。" />}
      {multiTag && <Text style={s.footnote}>複数カテゴリの支出は、それぞれのカテゴリに全額を計上しています。</Text>}
    </View>
    <Title text="最近保存した支出" />
    {recent.length ? recent.map(item=>(
      <Pressable key={item.id} style={s.expense} onPress={()=>edit(item)}>
        <View style={{flex:1}}>
          <Text style={s.expenseStore}>{item.storeName}</Text>
          <View style={s.badgeRow}>
            <Text style={s.expenseMeta}>{item.date}</Text>
            {tagsOf(item).map(tag=><View key={tag} style={s.categoryBadge}><Text style={s.categoryBadgeText}>{tag}</Text></View>)}
          </View>
        </View>
        <Text style={s.expenseAmount}>{yen(Number(item.amount))}</Text>
      </Pressable>
    )) : <Empty text="保存した支出はありません。"/>}</>;
}

function Add({draft,setDraft,imageUri,saving,editing,batchPosition,kind,categories,developerMode,chooseImage,submit,cancel}:{draft:ExpenseDraft;setDraft:(d:ExpenseDraft)=>void;imageUri?:string;saving:boolean;editing:boolean;batchPosition?:{index:number;total:number};kind:PaymentCandidate['kind'];categories:string[];developerMode:boolean;chooseImage:(c:boolean)=>void;submit:()=>void;cancel:()=>void}) {
  const set=(key:keyof ExpenseDraft,value:string)=>setDraft({...draft,[key]:value});
  const [showOcrDump, setShowOcrDump] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const complete = isSavable(draft);
  const tags = tagsOf(draft);
  const lowAmount = Boolean(draft.amount && draft.fieldConfidence && draft.fieldConfidence.amount < 0.6);
  const general = warningsFor(draft, 'general');
  const paymentOptions = [...new Set([...(draft.paymentMethod && draft.paymentMethod !== '未設定' ? [draft.paymentMethod] : []), ...commonPaymentMethods])];
  const allTags = [...new Set([...categories, ...tags])];

  return <View style={s.addContainer}>
    <View style={s.addHeading}>
      <View><Text style={s.addTitle}>{batchPosition?'読み取り結果を編集':editing?'編集':imageUri?'内容を確認':'手入力'}</Text>{batchPosition&&<Text style={s.batchNote}>{batchPosition.index}／{batchPosition.total}件目</Text>}</View>
    </View>

    {!editing && !imageUri && !batchPosition && <View style={s.quickRow}>
      <QuickIcon icon="camera" label="写真を撮る" onPress={()=>chooseImage(true)}/>
      <QuickIcon icon="images-outline" label="画像を選択" onPress={()=>chooseImage(false)} secondary/>
    </View>}

    {Platform.OS === 'web' && <Text style={s.warning}>ブラウザー版では手入力できます。画像の読み取りはスマートフォン版で利用してください。</Text>}

    {imageUri && <View style={s.imageCard}>
      <Image source={{uri:imageUri}} style={s.compactPreview} resizeMode="cover"/>
      <View style={s.imageCardInfo}>
        <Text style={s.imageCardTitle}>{draft.storeName || '店舗名未入力'}</Text>
        <Text style={s.imageCardAmount}>{draft.amount ? yen(Number(draft.amount)) : '金額未入力'}</Text>
        {!editing && <Pressable style={s.compactButton} onPress={()=>chooseImage(true)}>
          <Ionicons name="crop" size={13} color={colors.softGreenText}/><Text style={s.compactButtonText}>画像を調整・撮り直す</Text>
        </Pressable>}
      </View>
    </View>}

    <View style={s.card}>
      {kind !== 'expense' && draft.rawText ? <View style={s.kindBanner}><Ionicons name="information-circle" size={16} color={colors.warningText}/><Text style={s.kindText}>取引種別：{transactionLabels[kind]}（支出として保存するか確認してください）</Text></View> : null}
      {general.filter(w=>!w.startsWith('取引種別')).map(w=><Text key={w} style={s.formNotice}>{w}</Text>)}

      <Field label="店舗名" value={draft.storeName} onChange={v=>set('storeName',v)} required notes={warningsFor(draft,'storeName')}/>

      <DateField value={draft.date} guessed={Boolean(draft.dateGuessed)} notes={warningsFor(draft,'date')} onChange={v=>setDraft({...draft,date:v,dateGuessed:false,warnings:(draft.warnings??[]).filter(w=>w!==GUESSED_DATE_WARNING&&!/取引日を確認|日付を確認/.test(w))})}/>

      <Field label="金額 (円)" value={draft.amount} onChange={v=>setDraft({...draft,amount:v,warnings:(draft.warnings??[]).filter(w=>!/金額を特定|合計金額を確認|最も可能性の高い金額/.test(w))})} numeric required attention={lowAmount} notes={warningsFor(draft,'amount')}/>

      {draft.amountCandidates && draft.amountCandidates.length > 1 && <View style={{marginTop:-4,marginBottom: 10}}>
        <Text style={s.subLabel}>金額候補（タップで選択）</Text>
        <View style={s.chips}>
          {draft.amountCandidates.map(a=>(
            <Chip key={a} label={yen(Number(a))} active={draft.amount===a} onPress={()=>set('amount',a)}/>
          ))}
        </View>
      </View>}

      <View style={s.labelRow}><Text style={s.label}>カテゴリ</Text><Text style={s.hint}>複数選択できます</Text></View>
      <View style={s.chips}>
        {allTags.map(c=><Chip key={c} label={c} active={tags.includes(c)} check onPress={()=>setDraft(toggleTag(draft,c))}/>)}
      </View>

      <Pressable accessibilityRole="button" disabled={saving} style={[s.primary,(!complete||saving)&&s.primaryDisabled]} onPress={submit}>
        <Text style={s.primaryText}>{batchPosition?'一覧に反映':editing?'変更を保存':'この内容で保存'}</Text>
      </Pressable>

      <Pressable accessibilityRole="button" style={s.disclosure} onPress={()=>setShowOptional(!showOptional)}>
        <View><Text style={s.disclosureTitle}>支払方法・メモなど</Text><Text style={s.disclosureSummary}>{draft.paymentMethod || '未設定'}{draft.note ? ` · ${draft.note}` : ' · 任意'}</Text></View>
        <Ionicons name={showOptional?'chevron-up':'chevron-down'} size={16} color={colors.primary}/>
      </Pressable>
      {showOptional && <View style={s.optionalPanel}>
        <Text style={[s.label,s.labelGap]}>支払方法</Text>
        <View style={s.chips}>
          {paymentOptions.map(m=><Chip key={m} label={m} active={draft.paymentMethod===m} onPress={()=>set('paymentMethod',draft.paymentMethod===m?'未設定':m)}/>)}
        </View>
        <Field label="その他の支払方法" value={paymentOptions.includes(draft.paymentMethod)||draft.paymentMethod==='未設定'?'':draft.paymentMethod} onChange={v=>set('paymentMethod',v||'未設定')}/>
        <Field label="メモ" value={draft.note} onChange={v=>set('note',v)}/>
        <Text style={[s.label,s.labelGap]}>画像の種類</Text>
        <View style={s.chips}>
          <Chip label="紙レシート" active={draft.sourceType==='receipt'} onPress={()=>setDraft({...draft,sourceType:'receipt'})}/>
          <Chip label="決済画面" active={draft.sourceType==='payment_screenshot'} onPress={()=>setDraft({...draft,sourceType:'payment_screenshot'})}/>
        </View>
      </View>}

      <Pressable onPress={cancel}>
        <Text style={s.cancel}>{batchPosition?'変更せずに一覧へ戻る':editing?'編集をキャンセル':'入力をキャンセル'}</Text>
      </Pressable>

      {developerMode && <View style={s.debugSection}>
        <Pressable style={s.debugHeader} onPress={() => setShowOcrDump(!showOcrDump)}>
          <Text style={s.debugHeaderText}>OCR ダンプ (デバッグ情報) {showOcrDump ? '▲' : '▼'}</Text>
        </Pressable>
        {showOcrDump && <View style={s.debugContent}>
          <Text style={s.debugMeta}>信頼度: {Math.round((draft.confidence ?? 0) * 100)}% | 種別: {draft.sourceType} | 取引: {kind}</Text>
          {draft.amountCandidates?.length ? <Text style={s.debugMeta}>金額候補: {draft.amountCandidates.join(', ')}</Text> : null}
          <Text style={s.debugTextLabel}>抽出テキスト (Raw Text):</Text>
          <ScrollView style={s.debugScroll} nestedScrollEnabled>
            <Text style={s.debugText}>{draft.rawText || '(テキストは抽出されていません)'}</Text>
          </ScrollView>
        </View>}
      </View>}
    </View>
  </View>;
}

function History({month,setMonth,all,setAll,query,setQuery,filter,setFilter,categories,items,edit,remove}:{month:string;setMonth:(m:string)=>void;all:boolean;setAll:(v:boolean)=>void;query:string;setQuery:(q:string)=>void;filter:string;setFilter:(f:string)=>void;categories:string[];items:Expense[];edit:(e:Expense)=>void;remove:(e:Expense)=>void}) {
  return <>
    <View style={s.quickRow}>
      <Chip label={`全期間 (${items.length}件)`} active={all} onPress={()=>setAll(true)}/>
      <Chip label="月別表示" active={!all} onPress={()=>setAll(false)}/>
    </View>
    {!all && <MonthNav month={month} setMonth={setMonth}/>}
    <TextInput style={s.search} placeholder="🔍 店舗・メモ・支払方法を検索" placeholderTextColor="#8C9B94" value={query} onChangeText={setQuery}/>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipStrip}>
      <Chip label="すべて" active={filter==='すべて'} onPress={()=>setFilter('すべて')}/>
      {categories.map(c=><Chip key={c} label={c} active={filter===c} onPress={()=>setFilter(c)}/>)}
    </ScrollView>
    {items.length ? items.map(item=>(
      <View key={item.id} style={s.expense}>
        <Pressable style={{flex:1}} onPress={()=>edit(item)}>
          <Text style={s.expenseStore}>{item.storeName}</Text>
          <View style={s.badgeRow}>
            <Text style={s.expenseMeta}>{item.date} · {item.paymentMethod || '未設定'}</Text>
            {tagsOf(item).map(tag=><View key={tag} style={s.categoryBadge}><Text style={s.categoryBadgeText}>{tag}</Text></View>)}
          </View>
        </Pressable>
        <View style={s.amountSide}>
          <Text style={s.expenseAmount}>{yen(Number(item.amount))}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${item.storeName}を削除`} hitSlop={8} onPress={()=>remove(item)}>
            <Ionicons name="trash-outline" size={18} color={colors.accent} style={{marginTop:6}}/>
          </Pressable>
        </View>
      </View>
    )) : <Empty text={all?'保存した支出はありません。':'この月の支出はありません。'}/>}
  </>;
}

function Stats({month,setMonth,total,categories,multiTag}:{month:string;setMonth:(m:string)=>void;total:number;categories:{name:string;value:number}[];multiTag:boolean}) {
  return <>
    <MonthNav month={month} setMonth={setMonth}/>
    <Text style={s.eyebrow}>{monthLabel(month)}の分析</Text>
    <View style={s.card}>
      <Text style={s.statLabel}>月間支出合計</Text>
      <Text style={s.statTotal}>{yen(total)}</Text>
      {categories.length ? (
        <View style={{marginTop: 12}}>
          {categories.map(x=><Bar key={x.name} {...x} max={total}/>)}
        </View>
      ) : <Empty text="表示するデータがありません。" />}
      {multiTag && <Text style={s.footnote}>複数カテゴリの支出は、それぞれのカテゴリに全額を計上しているため、カテゴリの合計は月間合計より大きくなることがあります。</Text>}
    </View>
  </>;
}

function Settings({settings,update,newCategory,setNewCategory}:{settings:AppSettings;update:(s:AppSettings)=>void;newCategory:string;setNewCategory:(v:string)=>void}) {
  const [budget,setBudget]=useState(String(settings.monthlyBudget));
  const saveBudget=()=>{const n=Number(budget);if(n>=0)update({...settings,monthlyBudget:n});};
  const add=()=>{const c=newCategory.trim();if(c&&!settings.categories.includes(c)){update({...settings,categories:[...settings.categories,c]});setNewCategory('');}};
  return <>
    <Title text="設定"/>
    <View style={s.card}>
      <Field label="月間予算 (円)" value={budget} onChange={setBudget} numeric/>
      <Pressable style={s.secondaryButton} onPress={saveBudget}>
        <Text style={s.secondaryText}>予算を保存</Text>
      </Pressable>
    </View>

    <Title text="AI補助機能"/>
    <View style={s.card}>
      <View style={s.settingRow}>
        <View style={{flex:1}}>
          <Text style={s.settingTitle}>低信頼度の場合のみ利用</Text>
          <Text style={s.settingHelp}>有効時も、結果は必ず保存前に確認します。サーバーURLの設定が必要です。</Text>
        </View>
        <Switch
          trackColor={{ false: '#D2DCD6', true: colors.primary }}
          thumbColor={settings.aiFallbackEnabled ? colors.accent : '#FFFFFF'}
          value={settings.aiFallbackEnabled}
          onValueChange={v=>update({...settings,aiFallbackEnabled:v})}
        />
      </View>
    </View>

    <Title text="カテゴリ管理"/>
    <View style={s.card}>
      <View style={[s.inline, {marginBottom: 12}]}>
        <TextInput style={[s.input,{flex:1}]} placeholder="新しいカテゴリ名" placeholderTextColor="#8C9B94" value={newCategory} onChangeText={setNewCategory}/>
        <Pressable style={s.smallButton} onPress={add}>
          <Text style={s.primaryText}>追加</Text>
        </Pressable>
      </View>
      {settings.categories.map(c=>(
        <View key={c} style={s.settingRow}>
          <Text style={{fontWeight: '700', color: colors.text}}>{c}</Text>
          {c!=='その他' && (
            <Pressable onPress={()=>update({...settings,categories:settings.categories.filter(x=>x!==c)})}>
              <Text style={s.delete}>削除</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>

    <Title text="開発者向け"/>
    <View style={s.card}>
      <View style={s.settingRow}>
        <View style={{flex:1}}>
          <Text style={s.settingTitle}>OCRデバッグ情報を表示</Text>
          <Text style={s.settingHelp}>入力画面に、読み取った文字と信頼度を表示します。</Text>
        </View>
        <Switch
          trackColor={{ false: '#D2DCD6', true: colors.primary }}
          thumbColor={settings.developerMode ? colors.accent : '#FFFFFF'}
          value={Boolean(settings.developerMode)}
          onValueChange={v=>update({...settings,developerMode:v})}
        />
      </View>
    </View>
  </>;
}

function MonthNav({month,setMonth}:{month:string;setMonth:(m:string)=>void}) { return <View style={s.monthNav}><Pressable onPress={()=>setMonth(shiftMonth(month,-1))}><Text style={s.monthArrow}>‹</Text></Pressable><Text style={s.monthTitle}>{monthLabel(month)}</Text><Pressable onPress={()=>setMonth(shiftMonth(month,1))}><Text style={s.monthArrow}>›</Text></Pressable></View>; }
function Field({label,value,onChange,numeric=false,required=false,attention=false,notes=[]}:{label:string;value:string;onChange:(v:string)=>void;numeric?:boolean;required?:boolean;attention?:boolean;notes?:string[]}) {
  const flagged = (required && !value.trim()) || attention || notes.length > 0;
  return <View style={s.field}>
    <View style={s.labelRow}>
      <Text style={s.label}>{label}</Text>
      {flagged && <View style={s.flag}><Ionicons name="alert-circle" size={14} color={colors.danger}/><Text style={s.flagText}>{required && !value.trim() ? '入力が必要です' : '要確認'}</Text></View>}
    </View>
    <TextInput accessibilityLabel={label} style={[s.input,flagged&&s.inputAttention]} value={value} onChangeText={onChange} keyboardType={numeric?'numeric':'default'} placeholderTextColor="#8C9B94"/>
    {notes.map(note=><Text key={note} style={s.fieldNote}>{note}</Text>)}
  </View>;
}
function Title({text}:{text:string}) { return <Text style={s.title}>{text}</Text>; }
function Quick({label,onPress,secondary=false}:{label:string;onPress:()=>void;secondary?:boolean}) { return <Pressable style={[s.quick,secondary&&s.quickSecondary]} onPress={onPress}><Text style={[s.quickText,secondary&&s.quickTextSecondary]}>{label}</Text></Pressable>; }
function QuickIcon({icon,label,onPress,secondary=false}:{icon:'camera'|'images-outline';label:string;onPress:()=>void;secondary?:boolean}) { return <Pressable accessibilityRole="button" style={[s.quick,s.quickIcon,secondary&&s.quickSecondary]} onPress={onPress}><Ionicons name={icon} size={20} color={secondary?colors.softGreenText:'white'}/><Text style={[s.quickText,secondary&&s.quickTextSecondary]}>{label}</Text></Pressable>; }
function Chip({label,active,onPress,check=false}:{label:string;active:boolean;onPress:()=>void;check?:boolean}) { return <Pressable accessibilityRole={check?'checkbox':'button'} accessibilityState={check?{checked:active}:{selected:active}} style={[s.chip,active&&s.chipActive,check&&s.chipRow]} onPress={onPress}>{check&&active&&<Ionicons name="checkmark" size={14} color={colors.chipActiveText}/>}<Text style={[s.chipText,active&&s.chipTextActive]}>{label}</Text></Pressable>; }
function Bar({name,value,max}:{name:string;value:number;max:number}) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <View style={s.barRow}>
      <View style={s.barLabels}>
        <View style={s.barNameContainer}>
          <Text style={s.barName}>{name}</Text>
          <Text style={s.barPct}>{pct}%</Text>
        </View>
        <Text style={s.barValue}>{yen(value)}</Text>
      </View>
      <View style={s.barTrack}>
        <View style={[s.barFill,{width:`${max?Math.min(Math.max(value/max*100,4),100):0}%`}]} />
      </View>
    </View>
  );
}
function Empty({text}:{text:string}) { return <Text style={s.empty}>{text}</Text>; }

const colors = {
  bg: '#F2F5F3',
  cardBg: '#FFFFFF',
  cardBorder: '#E1E8E4',
  heroBg: '#2A3A34',
  heroText: '#FFFFFF',
  heroSub: '#B8C9C1',
  heroProgressTrack: '#3D5049',
  heroProgressFill: '#E07A5F',
  primary: '#2A3A34',
  accent: '#E07A5F',
  text: '#1A2521',
  textMuted: '#6D7C75',
  softGreenBg: '#E8F0EC',
  softGreenText: '#234438',
  chipActiveBg: '#2A3A34',
  chipActiveText: '#FFFFFF',
  chipInactiveBg: '#FFFFFF',
  chipInactiveBorder: '#D2DCD6',
  chipInactiveText: '#4A5B53',
  barTrack: '#E6EEE9',
  barFill: '#507C6C',
  warningBg: '#FFF4ED',
  warningText: '#B8502E',
  navBg: '#FFFFFF',
  navBorder: '#E2E8E4',
  navActive: '#2A3A34',
  navInactive: '#8C9B94',
  fabCamera: '#2A3A34',
  fabGallery: '#FFFFFF',
  danger: '#C2412D',
  dangerBg: '#FDF0EE'
};

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { fontSize: 22, fontWeight: '900', color: colors.text, letterSpacing: -0.5 },
  headerBadge: { backgroundColor: colors.softGreenBg, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder },
  headerBadgeText: { fontSize: 12, fontWeight: '800', color: colors.softGreenText },
  heroTag: { color: colors.heroSub, fontSize: 13, fontWeight: '700', marginBottom: 2 },
  page: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 20, paddingBottom: 110 },
  navSafe: { backgroundColor: colors.navBg },
  nav: { flexDirection: 'row', backgroundColor: colors.navBg, borderTopWidth: 1, borderTopColor: colors.navBorder },
  navItem: { flex: 1, alignItems: 'center', paddingTop: 13, paddingBottom: 10, gap: 5 },
  navText: { fontSize: 12, color: colors.navInactive, fontWeight: '700' },
  navActive: { color: colors.navActive },
  navDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.navActive },
  eyebrow: { color: colors.accent, fontWeight: '800', letterSpacing: 0.8, fontSize: 13, marginBottom: 8 },
  hero: { backgroundColor: colors.heroBg, borderRadius: 24, padding: 24, borderWidth: 1, borderColor: colors.cardBorder, shadowColor: '#1A2521', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 3 },
  heroAmount: { color: colors.heroText, fontSize: 38, fontWeight: '900', letterSpacing: -0.5 },
  heroMeta: { color: colors.heroSub, marginTop: 6, fontSize: 14, fontWeight: '600' },
  progress: { height: 10, backgroundColor: colors.heroProgressTrack, borderRadius: 10, marginTop: 18, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.heroProgressFill, borderRadius: 10 },
  quickRow: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  quick: { flex: 1, backgroundColor: colors.primary, padding: 14, borderRadius: 16, alignItems: 'center' },
  quickSecondary: { backgroundColor: colors.softGreenBg, borderWidth: 1, borderColor: colors.cardBorder },
  quickText: { color: colors.heroText, fontWeight: '800', fontSize: 14 },
  quickTextSecondary: { color: colors.softGreenText, fontWeight: '800', fontSize: 14 },
  title: { fontSize: 20, fontWeight: '900', color: colors.text, marginTop: 22, marginBottom: 12, letterSpacing: -0.3 },
  help: { color: colors.textMuted, lineHeight: 21 },
  warning: { backgroundColor: colors.warningBg, color: colors.warningText, padding: 12, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: '#F5D7C8' },
  preview: { height: 220, width: '100%', backgroundColor: colors.softGreenBg, borderRadius: 16 },
  loader: { margin: 30 },
  card: { backgroundColor: colors.cardBg, padding: 18, borderRadius: 20, marginBottom: 15, borderWidth: 1, borderColor: colors.cardBorder, shadowColor: '#1A2521', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 8, elevation: 1 },
  field: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '800', color: colors.textMuted },
  input: { borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: colors.bg, borderRadius: 12, padding: 13, fontSize: 16, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chipStrip: { gap: 8, paddingBottom: 12 },
  chip: { borderWidth: 1, borderColor: colors.chipInactiveBorder, backgroundColor: colors.chipInactiveBg, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 20 },
  chipActive: { backgroundColor: colors.chipActiveBg, borderColor: colors.chipActiveBg },
  chipText: { color: colors.chipInactiveText, fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: colors.chipActiveText, fontWeight: '800' },
  primary: { backgroundColor: colors.accent, padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 8 },
  primaryText: { color: 'white', fontWeight: '900', fontSize: 15 },
  cancel: { textAlign: 'center', color: colors.textMuted, marginTop: 15, fontWeight: '700' },
  confidence: { backgroundColor: colors.softGreenBg, color: colors.softGreenText, padding: 10, borderRadius: 10, marginBottom: 13, fontWeight: '800' },
  low: { backgroundColor: colors.warningBg, color: colors.warningText },
  monthNav: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, backgroundColor: colors.cardBg, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.cardBorder },
  monthArrow: { fontSize: 28, color: colors.primary, paddingHorizontal: 12, fontWeight: '800' },
  monthTitle: { fontSize: 18, fontWeight: '900', color: colors.text },
  search: { backgroundColor: colors.cardBg, borderWidth: 1, borderColor: colors.cardBorder, borderRadius: 14, padding: 13, fontSize: 15, color: colors.text, marginBottom: 12 },
  expense: { backgroundColor: colors.cardBg, padding: 16, borderRadius: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.cardBorder },
  expenseStore: { fontWeight: '900', fontSize: 16, color: colors.text },
  expenseMeta: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  amountSide: { alignItems: 'flex-end', marginLeft: 10 },
  expenseAmount: { fontWeight: '900', fontSize: 17, color: colors.text },
  delete: { color: colors.accent, fontWeight: '700', fontSize: 12, marginTop: 6 },
  statLabel: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginBottom: 4 },
  statTotal: { fontWeight: '900', fontSize: 28, color: colors.text, marginBottom: 12 },
  barRow: { marginBottom: 14 },
  barLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  barNameContainer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  barName: { fontWeight: '800', color: colors.text, fontSize: 14 },
  barPct: { fontSize: 11, fontWeight: '700', color: colors.textMuted, backgroundColor: colors.softGreenBg, paddingVertical: 1, paddingHorizontal: 6, borderRadius: 8 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  categoryBadge: { backgroundColor: colors.softGreenBg, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  categoryBadgeText: { color: colors.softGreenText, fontSize: 11, fontWeight: '700' },
  barValue: { fontWeight: '800', color: colors.text, fontSize: 14 },
  barTrack: { height: 10, backgroundColor: colors.barTrack, borderRadius: 10, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.barFill, borderRadius: 10 },
  empty: { color: colors.textMuted, textAlign: 'center', paddingVertical: 25 },
  inline: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  smallButton: { backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12 },
  secondaryButton: { backgroundColor: colors.softGreenBg, padding: 13, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.cardBorder },
  secondaryText: { color: colors.softGreenText, fontWeight: '900' },
  settingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
  settingTitle: { fontWeight: '800', color: colors.text },
  settingHelp: { fontSize: 12, color: colors.textMuted, marginTop: 4, lineHeight: 17 },
  fabContainer: { position: 'absolute', bottom: 96, right: 18, gap: 12, zIndex: 999 },
  fabButton: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fabCamera, borderRadius: 28, elevation: 6, shadowColor: '#1A2521', shadowOffset: { width: 0, height: 3 }, shadowOpacity: .22, shadowRadius: 5 },
  fabGallery: { backgroundColor: colors.fabGallery, borderWidth: 1, borderColor: colors.cardBorder },
  addContainer: { gap: 12 },
  addHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addTitle: { fontSize: 24, fontWeight: '900', color: colors.text },
  batchNote: { fontSize: 12, color: colors.textMuted, marginTop: 3 },
  skipButton: { paddingVertical: 9, paddingHorizontal: 11 },
  skipText: { fontSize: 13, color: colors.textMuted, fontWeight: '700' },
  formNotice: { color: colors.warningText, fontSize: 12, lineHeight: 18, marginBottom: 6 },
  inputAttention: { borderColor: colors.danger, borderWidth: 2, backgroundColor: colors.dangerBg },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  flagText: { color: colors.danger, fontSize: 12, fontWeight: '800' },
  fieldNote: { color: colors.danger, fontSize: 12, lineHeight: 17, marginTop: 6 },
  labelGap: { marginBottom: 6 },
  hint: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
  footnote: { fontSize: 11, color: colors.textMuted, lineHeight: 16, marginTop: 4 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.softGreenBg, borderWidth: 1, borderColor: colors.cardBorder, padding: 12, borderRadius: 14, marginBottom: 14 },
  resumeText: { flex: 1, color: colors.softGreenText, fontWeight: '800' },
  kindBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.warningBg, padding: 10, borderRadius: 10, marginBottom: 10 },
  kindText: { flex: 1, color: colors.warningText, fontSize: 12, fontWeight: '700', lineHeight: 17 },
  quickIcon: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  imageCard: { flexDirection: 'row', backgroundColor: colors.cardBg, padding: 12, borderRadius: 18, alignItems: 'center', gap: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.cardBorder },
  compactPreview: { width: 80, height: 100, borderRadius: 12, backgroundColor: colors.softGreenBg },
  imageCardInfo: { flex: 1, justifyContent: 'center' },
  imageCardTitle: { fontSize: 17, fontWeight: '800', color: colors.text },
  imageCardAmount: { fontSize: 22, fontWeight: '900', color: colors.primary, marginVertical: 4 },
  compactButton: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.softGreenBg, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, alignSelf: 'flex-start', marginTop: 4, borderWidth: 1, borderColor: colors.cardBorder },
  compactButtonText: { color: colors.softGreenText, fontSize: 12, fontWeight: '800' },
  confidenceBanner: { backgroundColor: colors.softGreenBg, padding: 10, borderRadius: 10, marginBottom: 12 },
  confidenceText: { color: colors.softGreenText, fontWeight: '800', fontSize: 13 },
  lowBanner: { backgroundColor: colors.warningBg },
  lowText: { color: colors.warningText },
  fieldRow: { flexDirection: 'row', gap: 10 },
  halfField: { flex: 1 },
  subLabel: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginBottom: 4 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 },
  primaryDisabled: { opacity: .55 },
  disclosure: { marginTop: 12, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.softGreenBg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.cardBorder },
  disclosureTitle: { fontSize: 13, fontWeight: '800', color: colors.softGreenText },
  disclosureSummary: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  disclosureArrow: { fontSize: 11, color: colors.primary, fontWeight: '900' },
  optionalPanel: { paddingTop: 12 },
  debugSection: { marginTop: 20, borderTopWidth: 1, borderTopColor: colors.cardBorder, paddingTop: 12 },
  debugHeader: { backgroundColor: colors.softGreenBg, padding: 10, borderRadius: 10, alignItems: 'center' },
  debugHeaderText: { color: colors.textMuted, fontWeight: '800', fontSize: 12 },
  debugContent: { backgroundColor: colors.cardBg, padding: 12, borderRadius: 10, marginTop: 8, borderWidth: 1, borderColor: colors.cardBorder },
  debugMeta: { fontSize: 12, fontWeight: '700', color: colors.textMuted, marginBottom: 4 },
  debugTextLabel: { fontSize: 12, fontWeight: '800', color: colors.text, marginTop: 6, marginBottom: 4 },
  debugScroll: { maxHeight: 140, backgroundColor: colors.bg, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.cardBorder },
  debugText: { fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontSize: 11, color: colors.text, lineHeight: 16 }
});
