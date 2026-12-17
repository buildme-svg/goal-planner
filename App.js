import React from 'react';
import {View,StatusBar,Alert,Platform} from 'react-native';
import {WebView} from 'react-native-webview';
import * as N from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
import html from './html';
N.setNotificationHandler({handleNotification:async()=>({shouldShowAlert:true,shouldPlaySound:true,shouldSetBadge:false})});
async function remind(classes){
  const {status}=await N.requestPermissionsAsync();
  if(status!=='granted'){Alert.alert('Notifications are off','Allow notifications for this app in phone settings.');return}
  if(Platform.OS==='android')await N.setNotificationChannelAsync('default',{name:'Planner',importance:N.AndroidImportance.HIGH});
  await N.cancelAllScheduledNotificationsAsync();
  const daily=(title,hour,minute)=>N.scheduleNotificationAsync({content:{title},trigger:{hour,minute,repeats:true}});
  const weekly=(title,weekday,hour,minute)=>N.scheduleNotificationAsync({content:{title},trigger:{weekday,hour,minute,repeats:true}});
  await daily('Log lunch and check your protein',13,30);
  await daily('Log dinner, sleep and training',21,0);
  await weekly('Weekly weigh-in',1,8,0);
  await weekly('Weekly review: open your summary',1,20,0);
  let n=0;
  for(const c of classes){const d=new Date(c.at);if(d>new Date()&&n<50){await N.scheduleNotificationAsync({content:{title:'Class soon',body:c.title},trigger:{date:d}});n++}}
  Alert.alert('Reminders set',`${n} class alerts plus daily and weekly reminders.`);
}
async function google(url,web){
  const r=await WebBrowser.openAuthSessionAsync(url,'goalplanner://auth');
  if(r.type==='success'&&r.url.includes('#'))web.current.injectJavaScript(`window.gpTokens(${JSON.stringify(r.url.split('#')[1])});true;`);
}
export default function App(){
  const web=React.useRef(null);
  return <View style={{flex:1,backgroundColor:'#09090a',paddingTop:StatusBar.currentHeight||0}}>
    <StatusBar barStyle="light-content" backgroundColor="#09090a"/>
    <WebView ref={web} originWhitelist={['*']} source={{html,baseUrl:'https://planner.app'}} javaScriptEnabled domStorageEnabled
      onMessage={e=>{try{const m=JSON.parse(e.nativeEvent.data);if(m.type==='remind')remind(m.classes);if(m.type==='google')google(m.url,web)}catch(x){}}}/>
  </View>;
}
