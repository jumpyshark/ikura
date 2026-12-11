import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { cleanupReview, newPhoto, preparePhoto, renderPhoto, type Filter, type ReviewPhoto } from '../services/imageReview';
import { fitImage, fullCrop, moveCorner, type Crop } from '../services/imageGeometry';
import { extractExpense } from '../services/ocr';
import type { PaymentCandidate } from '../services/payments';
import { BatchCamera } from './BatchCamera';
import { fillMissingDate, guessImageSource } from '../services/expenseHelpers';
import { Button, ButtonRow, Chip } from '../ui/kit';

export type ReviewedCandidate = PaymentCandidate & { imageUri:string };
/** An image handed to the flow from outside: the share sheet or 最新スクショ. */
export type IncomingImage = { uri:string; fileName?:string|null; mimeType?:string|null; width?:number|null; height?:number|null };
const LIMIT=10;
export function CaptureFlow({visible,onClose,onDiscard,onComplete,onDirty,entry,focusUri,incoming=[]}:{visible:boolean;onClose:()=>void;onDiscard:()=>void;onComplete:(rows:ReviewedCandidate[],signature:string)=>void;onDirty:(dirty:boolean)=>void;entry:'camera'|'gallery'|'review'|'shared';focusUri?:string;incoming?:IncomingImage[]}) {
  const [photos,setPhotos]=useState<ReviewPhoto[]>([]);
  const [stage,setStage]=useState<'capture'|'review'|'processing'>('capture');
  const [index,setIndex]=useState(0);
  const [working,setWorking]=useState(false);
  const [editingCrop,setEditingCrop]=useState(false);
  const [original,setOriginal]=useState(false);
  const [showAdjustments,setShowAdjustments]=useState(false);
  const [progress,setProgress]=useState('');
  const [retakeId,setRetakeId]=useState<string>();
  const lock=useRef(false),generation=useRef(0),alive=useRef(true);
  const generated=useRef<string[]>([]);
  const results=useRef(new Map<string,ReviewedCandidate[]>());
  const attempted=useRef(new Set<string>());
  const galleryLaunchPending=useRef(false);
  const sharedPending=useRef(false);
  const photo=photos[index];
  useEffect(()=>onDirty(photos.length>0),[photos.length,onDirty]);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false; generation.current++; void cleanupReview(generated.current);};},[]);
  const track=(uri:string)=>{ if(alive.current) generated.current.push(uri); else void cleanupReview([uri]); };
  const update=(next:ReviewPhoto)=>setPhotos(previous=>previous.map(p=>p.id===next.id?next:p));
  const work=async (job:(token:number)=>Promise<void>)=>{
    if(lock.current) return;
    lock.current=true; setWorking(true); const token=++generation.current;
    try {await job(token);} catch(error) {if(alive.current && token===generation.current) Alert.alert('処理できませんでした',error instanceof Error && error.message.includes('最新版のアプリ') ? '画像の確認機能を利用するには、最新版のアプリをインストールしてください。' : '画像は残っています。もう一度お試しいただくか、画像を変更してください。');}
    finally {if(alive.current && token===generation.current) {lock.current=false;setWorking(false);}}
  };
  const active=(token:number)=>alive.current && token===generation.current;
  const cancelWork=()=>{generation.current++;lock.current=false;setWorking(false);setStage(photos.length?'review':'capture');setProgress('');};
  const discard=()=>Alert.alert('未保存の内容を破棄しますか？','画像・切り取り設定・未保存の入力内容が消えます。保存済みの支出は削除されません。',[
    {text:'戻る',style:'cancel'}, {text:'破棄する',style:'destructive',onPress:onDiscard}
  ]);
  /** Opens the photo library directly; each image's type (receipt photo or screenshot) is guessed, then everything is read. */
  const pick=()=>void work(async token=>{
    if(photos.length>=LIMIT) {Alert.alert('画像は10枚までです','先に現在の画像を読み取ってください。');return;}
    const options:ImagePicker.ImagePickerOptions={mediaTypes:['images'],quality:1,allowsEditing:false};
    const picked=await ImagePicker.launchImageLibraryAsync({...options,allowsMultipleSelection:true,selectionLimit:LIMIT-photos.length,orderedSelection:true});
    if(!active(token)) return;
    if(picked.canceled) { if(!photos.length && entry==='gallery') onClose(); return; }
    const screen=Dimensions.get('screen');
    const added=picked.assets.slice(0,LIMIT-photos.length).map(a=>newPhoto(a.uri,guessImageSource(a,screen)));
    if(!added.length) return;
    const all=[...photos,...added];
    setPhotos(all);
    await readPhotos(all,token);
  });
  useEffect(()=>{
    if(!visible)return;
    setEditingCrop(false);setOriginal(false);setShowAdjustments(entry==='review');setRetakeId(undefined);
    if(entry==='review' && photos.length) {setStage('review');setIndex(Math.max(0,photos.findIndex(p=>p.previewUri===focusUri)));}
    else {setStage('capture');galleryLaunchPending.current=entry==='gallery';sharedPending.current=entry==='shared';}
  },[visible]);
  /** Shared or latest-screenshot images: classify each, then read them straight away (no camera, no picker). */
  const importIncoming=()=>void work(async token=>{
    const screen=Dimensions.get('screen');
    const sized=await Promise.all(incoming.slice(0,LIMIT).map(item=>item.width&&item.height?Promise.resolve(item):new Promise<IncomingImage>(resolve=>Image.getSize(item.uri,(width,height)=>resolve({...item,width,height}),()=>resolve(item)))));
    if(!active(token)) return;
    const added=sized.map(item=>newPhoto(item.uri,item.width&&item.height?guessImageSource({uri:item.uri,fileName:item.fileName,mimeType:item.mimeType,width:item.width,height:item.height},screen):'screenshot'));
    if(!added.length) { onClose(); return; }
    setPhotos(added);
    await readPhotos(added,token);
  });
  const showGallery=()=>{
    if(sharedPending.current) { sharedPending.current=false; importIncoming(); return; }
    if(!galleryLaunchPending.current)return;
    galleryLaunchPending.current=false;
    // Wait until the full-screen modal is presented before opening the native picker.
    // Launching both presentations in the same render can leave iOS/Android unresponsive.
    pick();
  };
  const addPhoto=(uri:string)=>{
    const next=newPhoto(uri,'receipt');
    if(retakeId){setPhotos(old=>old.map(p=>p.id===retakeId?next:p));setRetakeId(undefined);setStage('review');}
    else {
      setPhotos(old=>old.length<LIMIT?[...old,next]:old);
    }
  };
  const prepareCurrent=()=>void work(async token=>{
    if(!photo) return;
    const base=await preparePhoto(photo,track);
    if(!active(token)) return;
    const rendered=await renderPhoto(base,track);
    if(active(token)) update(rendered);
  });
  useEffect(()=>{if(visible && stage==='review' && photo && !photo.baseUri && !working && !attempted.current.has(photo.id)) {attempted.current.add(photo.id);prepareCurrent();}},[visible,stage,photo?.id,working]);
  const render=(next:ReviewPhoto)=>void work(async token=>{
    const rendered=await renderPhoto({...next,approved:false},track);
    if(active(token)) {update(rendered);setEditingCrop(false);setOriginal(false);}
  });
  const rotate=()=>void work(async token=>{
    if(!photo) return;
    const next=await preparePhoto({...photo,rotation:(photo.rotation+1)%4},track);
    if(!active(token)) return;
    const rendered=await renderPhoto(next,track);
    if(active(token)) {update(rendered);setEditingCrop(false);}
  });
  /** Corrects and reads every photo, then hands the results to the form. Used straight after capture. */
  const readPhotos=async(list:ReviewPhoto[],token:number)=>{
    if(!list.length) return;
    setStage('processing');
    const all:ReviewedCandidate[]=[];
    for(let i=0;i<list.length;i++) {
      if(!active(token)) return;
      let p=list[i]!;
      setProgress(`画像を補正・読み取り中：${i+1}／${list.length}枚`);
      try {
        if(!p.baseUri) {p=await preparePhoto(p,track);if(!active(token))return;update(p);}
        if(!p.previewUri) {p=await renderPhoto(p,track);if(!active(token))return;update(p);}
      } catch {
        if(active(token)){setIndex(i);setStage('review');Alert.alert('画像を補正できませんでした',`${i+1}枚目を撮り直すか、削除してください。他の画像は残っています。`);}
        return;
      }
      const uri=p.previewUri!;
      let rows=results.current.get(uri);
      if(!rows) {
        try {
          rows=(await extractExpense(uri)).map(row=>({...row,imageUri:uri}));
        }
        catch {
          if(!active(token))return;
          rows=[{kind:'unknown',imageUri:uri,draft:fillMissingDate({storeName:'',date:'',amount:'',category:'その他',paymentMethod:'未設定',note:'',sourceType:p.source==='screenshot'?'payment_screenshot':'receipt',confidence:0,rawText:'',warnings:['文字を読み取れませんでした。画像を見ながら入力するか、画像を調整してください。']})}];
        }
        if(!active(token)) return;
        results.current.set(uri,rows);
      }
      all.push(...rows);
    }
    if(active(token)) {setStage('review');onComplete(all,all.map(row=>row.imageUri).join('|'));}
  };
  const read=()=>void work(token=>readPhotos(photos,token));
  const changeSource=(source:ReviewPhoto['source'])=>void work(async token=>{
    if(!photo||photo.source===source) return;
    const next=await preparePhoto({...photo,source,filter:source==='screenshot'?'original':'mono'},track);
    if(!active(token)) return;
    const rendered=await renderPhoto(next,track);
    if(active(token)) {update(rendered);setEditingCrop(false);}
  });
  return <Modal visible={visible} presentationStyle="fullScreen" animationType="slide" onShow={showGallery} onRequestClose={()=>working?cancelWork():onClose()}><SafeAreaProvider style={{flex:1}}><SafeAreaView style={s.safe} edges={['top','bottom','left','right']}>
    <View style={s.header}><Text style={s.title}>{stage==='capture'?'撮影':stage==='review'?`画像の調整 ${index+1}/${photos.length}`:'読み取り中'}</Text><Button size="sm" icon="close" label="閉じる" disabled={working} onPress={onClose}/></View>
    <Text style={s.steps}>{stage==='capture'?'撮影するか、左下から画像を選択':stage==='review'?'調整したら「読み取り直す」を押してください':'店名・日付・金額を抽出しています'}</Text>
    {stage==='capture'?<>{working?<View style={s.center}><ActivityIndicator/></View>:visible?<BatchCamera key={retakeId??'batch'} uris={retakeId?[]:photos.map(p=>p.originalUri)} limit={retakeId?1:LIMIT} onPhoto={addPhoto} onDone={retakeId?()=>undefined:read} onRemove={i=>setPhotos(old=>old.filter((_,at)=>at!==i))} onGallery={pick}/>:null}</>:stage==='processing'?<View style={s.center}><ActivityIndicator size="large"/><Text>{progress}</Text><Text style={s.help}>画像を1枚ずつ処理しています。</Text><Button icon="stop-circle-outline" label="読み取りを中止" keepLabel accessibilityLabel="読み取りを中止して画像確認に戻る" onPress={cancelWork}/></View>:editingCrop&&photo?<View style={s.page}>
      <CropEditor photo={photo} onChange={crop=>update({...photo,crop,approved:false,previewUri:undefined})}/>
      <ButtonRow>
        <Button icon="expand-outline" label="全体に戻す" keepLabel disabled={working} onPress={()=>render({...photo,crop:fullCrop()})}/>
        <Button grow variant="primary" icon="checkmark" label="この範囲を適用" keepLabel disabled={working} onPress={()=>render(photo)}/>
      </ButtonRow>
      {working&&<ActivityIndicator/>}
    </View>:<ScrollView contentContainerStyle={s.page}>
      {photo?<>
        {photos.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.reviewThumbs}>{photos.map((item,at)=><Pressable key={item.id} accessibilityLabel={`${at+1}枚目を表示`} onPress={()=>{setIndex(at);setEditingCrop(false);setOriginal(false);}} style={[s.reviewThumbWrap,at===index&&s.reviewThumbActive]}><Image source={{uri:item.previewUri??item.originalUri}} style={s.reviewThumb}/><Text style={s.reviewThumbNumber}>{at+1}</Text></Pressable>)}</ScrollView>}
        <View style={s.autoBanner}><Text style={s.autoTitle}>✓ 自動補正済み</Text><Text style={s.autoHelp}>必要なときだけ調整</Text></View>
        {photo.warnings.map(w=><Text key={w} style={s.warning}>{w}</Text>)}
        {photo.baseUri && photo.width && photo.height ? editingCrop ? <CropEditor key={photo.id+photo.rotation} photo={photo} onChange={crop=>update({...photo,crop,approved:false,previewUri:undefined})}/> : <Image source={{uri:original?photo.baseUri:photo.previewUri??photo.baseUri}} style={s.preview} resizeMode="contain"/> : <Image source={{uri:photo.originalUri}} style={s.preview} resizeMode="contain"/>}
        {working&&<ActivityIndicator/>}
        {!photo.baseUri && !working && <Button icon="refresh" label="画像の準備を再試行" keepLabel onPress={prepareCurrent}/>}
        <Button variant="primary" icon="scan-outline" label="読み取り直す" keepLabel disabled={working||editingCrop||!photo.previewUri} onPress={read}/>
        {photo.baseUri && <>
          <Pressable accessibilityRole="button" style={s.adjustToggle} onPress={()=>setShowAdjustments(!showAdjustments)}><View><Text style={s.adjustTitle}>画像を調整</Text><Text style={s.adjustSummary}>切り取り・回転・フィルター</Text></View><Text style={s.adjustArrow}>{showAdjustments?'▲':'▼'}</Text></Pressable>
          {showAdjustments && <View style={s.adjustPanel}>
            <View style={s.wrapRow}>
              <Button size="sm" icon="crop" label="切り取り" keepLabel accessibilityLabel="切り取り範囲を調整" disabled={working} onPress={()=>setEditingCrop(true)}/>
              <Button size="sm" icon="refresh" label="回転" keepLabel accessibilityLabel="右に90度回転" disabled={working} onPress={rotate}/>
              <Button size="sm" icon="contrast-outline" label={original?'補正後':'元画像'} keepLabel accessibilityLabel={original?'補正後を表示':'元画像と比較'} disabled={working||editingCrop} onPress={()=>setOriginal(!original)}/>
              <Button size="sm" icon="expand-outline" label="全体" keepLabel accessibilityLabel="切り取りをリセット" disabled={working} onPress={()=>render({...photo,crop:fullCrop()})}/>
              <Button size="sm" variant="danger" icon="trash-outline" label="削除" accessibilityLabel="この画像を削除" disabled={working} onPress={()=>{setPhotos(old=>old.filter(p=>p.id!==photo.id));setIndex(Math.max(0,index-1));if(photos.length===1)setStage('capture');}}/>
            </View>
            <Text style={s.adjustLabel}>画像の種類</Text><View style={s.wrapRow}>{([['receipt','紙レシート'],['screenshot','決済画面']] as [ReviewPhoto['source'],string][]).map(([source,label])=><Chip small key={source} label={label} active={photo.source===source} onPress={()=>{ if(!working&&!editingCrop) changeSource(source); }}/>)}</View>
            <Text style={s.adjustLabel}>フィルター</Text><View style={s.wrapRow}>{([['original','元の色'],['enhanced','くっきり'],['mono','白黒']] as [Filter,string][]).map(([filter,label])=><Chip small key={filter} label={label} active={photo.filter===filter} onPress={()=>{ if(!working&&!editingCrop) render({...photo,filter}); }}/>)}</View>
          </View>}
        </>}
        <ButtonRow>
          <Button grow icon="camera-reverse-outline" label="撮り直す" keepLabel disabled={working} onPress={()=>{setRetakeId(photo.id);setStage('capture');setEditingCrop(false);}}/>
          <Button grow icon="add" label="追加で撮影" keepLabel disabled={working} onPress={()=>setStage('capture')}/>
        </ButtonRow>
      </>:null}
      <Button variant="danger" icon="trash-outline" label="撮影をすべて破棄" keepLabel disabled={working} onPress={discard}/>
    </ScrollView>}
  </SafeAreaView></SafeAreaProvider></Modal>;
}

function CropEditor({photo,onChange}:{photo:ReviewPhoto;onChange:(crop:Crop)=>void}) {
  const [availableWidth,setWidth]=useState(0);
  const screen=useWindowDimensions();
  const {width,height}=fitImage(photo.width!,photo.height!,Math.max(0,availableWidth-44),Math.min(380,screen.height*.4));
  const c=photo.crop;
  return <View onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={{width:'100%',paddingVertical:22,alignItems:'center'}}>{width>0&&<View style={{width,height}}>
    <Image key={`${photo.baseUri}-${Math.round(width)}`} source={{uri:photo.baseUri}} style={{width,height}} resizeMode="contain" resizeMethod="resize"/>
    <View pointerEvents="none" style={{position:'absolute',left:c.x*width,top:c.y*height,width:c.width*width,height:c.height*height,borderWidth:2,borderColor:'#F2541B'}}/>
    {[[c.x,c.y],[c.x+c.width,c.y],[c.x+c.width,c.y+c.height],[c.x,c.y+c.height]].map(([x,y],i)=><Corner key={i} x={x!} y={y!} width={width} height={height} label={['左上','右上','右下','左下'][i]!} move={(nx,ny)=>onChange(moveCorner(c,i,nx,ny))}/>)}
  </View>}<Text style={[s.help,{marginTop:24}]}>丸い印を動かして範囲を調整してください。</Text></View>;
}
function Corner({x,y,width,height,label,move}:{x:number;y:number;width:number;height:number;label:string;move:(x:number,y:number)=>void}) {
  const latest=useRef({x,y,width,height,move});latest.current={x,y,width,height,move};
  const start=useRef({x,y});
  const pan=useRef(PanResponder.create({onStartShouldSetPanResponder:()=>true,onMoveShouldSetPanResponder:()=>true,onPanResponderGrant:()=>{start.current={x:latest.current.x,y:latest.current.y};},onPanResponderMove:(_,g)=>latest.current.move(start.current.x+g.dx/latest.current.width,start.current.y+g.dy/latest.current.height)})).current;
  return <View accessibilityLabel={`${label}の切り取り位置`} {...pan.panHandlers} style={{position:'absolute',left:x*width-20,top:y*height-20,width:40,height:40,alignItems:'center',justifyContent:'center'}}><View style={{width:20,height:20,borderRadius:10,backgroundColor:'#F2541B',borderWidth:2,borderColor:'white'}}/></View>;
}
const s=StyleSheet.create({safe:{flex:1,backgroundColor:'#f7f7f6'},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:18,paddingTop:4},title:{fontSize:18,fontWeight:'800',color:'#292f2d',marginVertical:10},steps:{color:'#777d7b',fontSize:12,paddingHorizontal:18,paddingBottom:10},page:{padding:18,gap:10},help:{fontSize:14,color:'#626866',lineHeight:22},button:{padding:12,borderRadius:12,backgroundColor:'#eceeed',marginVertical:3,flexGrow:1},buttonText:{textAlign:'center',color:'#404745',fontWeight:'700'},primary:{backgroundColor:'#F2541B',paddingVertical:15},thumbs:{flexDirection:'row',flexWrap:'wrap',gap:14},thumb:{width:90,height:115,borderRadius:8},preview:{width:'100%',height:380,backgroundColor:'#e7e8e7',borderRadius:16},row:{flexDirection:'row',gap:8},wrapRow:{flexDirection:'row',flexWrap:'wrap',gap:6},warning:{color:'#9a572e',paddingVertical:5},center:{flex:1,alignItems:'center',justifyContent:'center',gap:20},autoBanner:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:'#eeeeec',paddingVertical:9,paddingHorizontal:12,borderRadius:10},autoTitle:{color:'#464c4a',fontWeight:'900'},autoHelp:{color:'#777d7b',fontSize:11},adjustToggle:{padding:12,borderRadius:12,backgroundColor:'white',borderWidth:1,borderColor:'#dedfdd',flexDirection:'row',alignItems:'center',justifyContent:'space-between'},adjustTitle:{color:'#343a38',fontWeight:'800'},adjustSummary:{color:'#777d7b',fontSize:12,marginTop:2},adjustArrow:{color:'#606664',fontWeight:'900'},adjustPanel:{gap:7,padding:10,borderWidth:1,borderColor:'#dedfdd',borderRadius:12},adjustLabel:{fontSize:13,fontWeight:'800',color:'#626866',marginTop:4},reviewThumbs:{gap:9,paddingVertical:2},reviewThumbWrap:{borderWidth:2,borderColor:'transparent',borderRadius:10,padding:2},reviewThumbActive:{borderColor:'#F2541B'},reviewThumb:{width:54,height:68,borderRadius:6,backgroundColor:'#e7e8e7'},reviewThumbNumber:{position:'absolute',right:4,bottom:4,color:'white',backgroundColor:'#343a38',fontSize:10,paddingHorizontal:4,borderRadius:6},iconRow:{flexDirection:'row',justifyContent:'space-around'},iconButton:{width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center',backgroundColor:'#eceeed'},iconDestructive:{backgroundColor:'#f8e9e6'},iconSymbol:{fontSize:22,color:'#424846',fontWeight:'700'},discardRow:{alignItems:'center',paddingTop:4}});
