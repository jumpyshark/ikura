import { CameraView, useCameraPermissions } from 'expo-camera';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '../ui/kit';
import { useUiPrefs } from '../ui/prefs';

const accent = '#F2541B';

export function BatchCamera({uris,onPhoto,onDone,onGallery,onRemove,limit=10}:{uris:string[];onPhoto:(uri:string)=>void;onDone:()=>void;onGallery:()=>void;onRemove:(index:number)=>void;limit?:number}) {
  const camera=useRef<CameraView>(null),locked=useRef(false),mounted=useRef(true);
  const [permission,requestPermission]=useCameraPermissions();
  const [ready,setReady]=useState(false),[shooting,setShooting]=useState(false),[torch,setTorch]=useState(false);
  const [foreground,setForeground]=useState(AppState.currentState==='active');
  const [failed,setFailed]=useState(false),[restart,setRestart]=useState(0);
  const { showButtonLabels } = useUiPrefs();
  useEffect(()=>{mounted.current=true;const listener=AppState.addEventListener('change',state=>{setForeground(state==='active');setReady(false);});return ()=>{mounted.current=false;listener.remove();};},[]);
  useEffect(()=>{if(permission && !permission.granted && permission.canAskAgain) void requestPermission();},[permission?.status]);
  const full=uris.length>=limit;
  const shoot=async()=>{
    if(locked.current||!ready||full)return;
    locked.current=true;setShooting(true);
    try {const image=await camera.current?.takePictureAsync({quality:1,skipProcessing:false});if(mounted.current && image)onPhoto(image.uri);}
    catch {if(mounted.current)Alert.alert('撮影できませんでした','端末を安定させて、もう一度撮影してください。');}
    finally {locked.current=false;if(mounted.current)setShooting(false);}
  };
  return <View style={s.root}>
    <View style={s.cameraBox}>
      {!permission?<ActivityIndicator/>:!permission.granted?<View style={s.message}><Text>撮影にはカメラの許可が必要です。画像の選択はそのまま使えます。</Text><Button variant="primary" icon="camera-outline" label="カメラを許可" keepLabel onPress={()=>void requestPermission()}/><Button icon="settings-outline" label="端末の設定を開く" keepLabel onPress={()=>void Linking.openSettings()}/></View>:failed?<View style={s.message}><Text>カメラを起動できませんでした。</Text><Button icon="refresh" label="再試行" onPress={()=>{setFailed(false);setRestart(n=>n+1);}}/></View>:foreground?<CameraView key={restart} ref={camera} style={StyleSheet.absoluteFill} facing="back" mode="picture" enableTorch={torch} onCameraReady={()=>setReady(true)} onMountError={()=>{setReady(false);setFailed(true);}}/>:<Text style={s.paused}>カメラは一時停止中です。</Text>}
      {permission?.granted && !failed && <>
        <Pressable accessibilityRole="button" accessibilityLabel={torch?'ライトを消す':'ライトをつける'} accessibilityState={{selected:torch,disabled:!ready}} disabled={!ready||shooting} onPress={()=>setTorch(!torch)} style={[s.flash,torch&&s.flashOn,!ready&&{opacity:.4}]} hitSlop={8}>
          <Ionicons name={torch?'flash':'flash-off'} size={18} color={torch?'#2a2a2a':'white'}/>{showButtonLabels&&<Text style={[s.flashText,torch&&{color:'#2a2a2a'}]}>ライト</Text>}
        </Pressable>
        <View pointerEvents="none" style={s.hint}><Text style={s.hintText}>{full?`${limit}枚まで撮影しました`:'1枚に1つのレシート'}</Text></View>
      </>}
    </View>
    {uris.length>0 && <ScrollView horizontal style={s.strip} contentContainerStyle={{gap:8}} showsHorizontalScrollIndicator={false}>{uris.map((uri,i)=><Pressable key={uri+i} accessibilityLabel={`${i+1}枚目を削除`} disabled={shooting} onPress={()=>Alert.alert(`${i+1}枚目を削除しますか？`,'他の画像は残ります。',[{text:'戻る',style:'cancel'},{text:'削除',style:'destructive',onPress:()=>onRemove(i)}])}><Image source={{uri}} style={s.thumb}/><Text style={s.thumbNumber}>{i+1}</Text></Pressable>)}</ScrollView>}
    <View style={s.controls}>
      <Pressable accessibilityRole="button" accessibilityLabel="画像を選択" disabled={shooting} onPress={onGallery} style={[s.side,shooting&&{opacity:.4}]}>
        <Ionicons name="images-outline" size={showButtonLabels?22:25} color="#3a403e"/>{showButtonLabels&&<Text style={s.sideText}>画像</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="写真を撮る" disabled={!ready||shooting||full} onPress={()=>void shoot()} style={[s.shutter,(!ready||shooting||full)&&{opacity:.4}]}>{shooting?<ActivityIndicator color={accent}/>:<View style={s.shutterInner}/>}</Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`読み取りへ（${uris.length}枚）`} disabled={shooting||!uris.length} onPress={onDone} style={[s.done,(shooting||!uris.length)&&{opacity:.35}]}>
        <Text style={s.doneText}>読み取り</Text>
        <View style={s.badge}><Text style={s.badgeText}>{uris.length}</Text></View>
      </Pressable>
    </View>
  </View>;
}
const s=StyleSheet.create({
  root:{flex:1,paddingHorizontal:16,paddingBottom:8,gap:10},
  cameraBox:{flex:1,minHeight:80,overflow:'hidden',borderRadius:18,backgroundColor:'#1f2422',justifyContent:'center'},
  message:{padding:20,gap:12,backgroundColor:'#f7f7f6'},
  paused:{color:'white',textAlign:'center'},
  flash:{position:'absolute',top:12,right:12,height:36,minWidth:36,paddingHorizontal:9,borderRadius:18,flexDirection:'row',gap:4,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(0,0,0,.45)'},
  flashText:{color:'white',fontWeight:'800',fontSize:12},
  flashOn:{backgroundColor:'#ffd54a'},
  hint:{position:'absolute',left:12,bottom:12,backgroundColor:'rgba(0,0,0,.45)',paddingVertical:5,paddingHorizontal:10,borderRadius:12},
  hintText:{color:'white',fontSize:12,fontWeight:'700'},
  strip:{maxHeight:62,flexGrow:0},
  thumb:{width:48,height:58,borderRadius:8},
  thumbNumber:{position:'absolute',right:3,bottom:3,color:'white',backgroundColor:'#343a38',fontSize:10,paddingHorizontal:4,borderRadius:6,overflow:'hidden'},
  controls:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:6},
  side:{width:58,height:54,borderRadius:14,alignItems:'center',justifyContent:'center',gap:1,backgroundColor:'#eceeed'},
  sideText:{fontSize:10,fontWeight:'800',color:'#3a403e'},
  shutter:{width:72,height:72,borderRadius:36,borderWidth:3,borderColor:accent,alignItems:'center',justifyContent:'center',backgroundColor:'white'},
  shutterInner:{width:58,height:58,borderRadius:29,backgroundColor:accent},
  done:{minWidth:54,height:54,borderRadius:14,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:6,backgroundColor:accent},
  doneText:{color:'white',fontWeight:'900'},
  badge:{minWidth:22,height:22,borderRadius:11,backgroundColor:'white',alignItems:'center',justifyContent:'center',paddingHorizontal:5},
  badgeText:{color:accent,fontWeight:'900',fontSize:12},
  button:{padding:12,borderRadius:12,backgroundColor:'#eceeed'},
});
