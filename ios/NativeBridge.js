/* Native file runtime for Joaninha. Injected before the original web app. */
(function (root) {
  'use strict';
  const handler = root.webkit.messageHandlers.nativeRuntime;
  const request = payload => handler.postMessage(payload);
  // Only this native build has removed the form accessory bar. Reuse the
  // actual visualViewport keyboard measurement, without the PWA's 34px
  // accessory compensation; the existing composer formula adds 12px.
  // During keyboard opening, keep the composer above the safe area until
  // the actual viewport height changes (also covers a hardware keyboard).
  function installNativeKeyboardLayout(){
    if(document.getElementById('joaninha-native-keyboard-layout'))return;
    const style=document.createElement('style');
    style.id='joaninha-native-keyboard-layout';
    style.textContent='html #app.keyboard-on{--ios-accessory-gap:0px;--composer-vertical-offset:max(0px,calc(var(--safe-bottom) - var(--kbd-h) - 12px));}';
    (document.head||document.documentElement).appendChild(style);
  }
  if(document.documentElement)installNativeKeyboardLayout();
  else document.addEventListener('DOMContentLoaded',installNativeKeyboardLayout,{once:true});
  root.__joaninhaNativeReload = () => request({op:'reload'});
  try { Object.defineProperty(navigator,'standalone',{value:true,configurable:true}); } catch {}
  // Persist the existing site's keys across release directories and restarts.
  const state = root.__joaninhaSaved || {};
  delete root.__joaninhaSaved;
  const persist = data => root.webkit.messageHandlers.persist.postMessage(data);
  try {
    const ls = root.localStorage;
    for (const k of Object.keys(state)) ls.setItem(k,state[k]);
    const set=Storage.prototype.setItem, remove=Storage.prototype.removeItem, clear=Storage.prototype.clear;
    function sync() {const snap={};for(let i=0;i<ls.length;i++){const key=ls.key(i);snap[key]=ls.getItem(key);}persist(snap);}
    Storage.prototype.setItem=function(k,v){set.call(this,k,v);if(this===ls)sync();};
    Storage.prototype.removeItem=function(k){remove.call(this,k);if(this===ls)sync();};
    Storage.prototype.clear=function(){clear.call(this);if(this===ls)sync();};
  } catch {
    const data=Object.assign(Object.create(null),state);
    const sync=()=>persist(data);
    const storage={getItem:k=>Object.prototype.hasOwnProperty.call(data,k)?data[k]:null,
      setItem(k,v){data[String(k)]=String(v);sync();},
      removeItem(k){delete data[k];sync();},clear(){Object.keys(data).forEach(k=>delete data[k]);sync();},
      key:i=>Object.keys(data)[i]??null,get length(){return Object.keys(data).length;}};
    try{Object.defineProperty(root,'localStorage',{value:storage,configurable:true});}catch{}
  }
  const worker={
    postMessage(message,ports){
      const port=ports&&ports[0];
      if(!port)return;
      const ops={STATUS:'status',REPAIR:'status',DOWNLOAD_UPDATE:'stage',ACTIVATE_UPDATE:'activate'};
      const send=result=>{try{port.postMessage(result);}catch{}};
      const op=ops[message?.type];
      if(!op){send({ok:false,error:'Mensagem desconhecida'});return;}
      request({op,version:message.version??null}).then(result=>send({ok:true,...result}),error=>send({ok:false,error:String(error?.message||error)}));
    }
  };
  const serviceWorker={controller:worker,ready:Promise.resolve({active:worker}),
    register:()=>Promise.resolve({active:worker}),addEventListener(){},removeEventListener(){}};
  root.__joaninhaNativeWorker=serviceWorker;
  try{Object.defineProperty(navigator,'serviceWorker',{value:serviceWorker,configurable:true});}catch{}
  let checked=false;
  const originalFetch=root.fetch.bind(root);
  function response(data,type='text/plain; charset=utf-8'){return new Response(data,{status:200,headers:{'Content-Type':type}});}
  root.fetch=function(input,init){
    let url;
    try {url=new URL(typeof input==='string'?input:input.url||input.href,location.href);}catch{return originalFetch(input,init);}
    const method=String(init?.method||input?.method||'GET').toUpperCase();
    if(method!=='GET')return originalFetch(input,init);
    if(url.href==='https://11z.co/_w/5156/selection') {
      return request({op:'inject'}).then(result=>response(result.text,'application/json'));
    }
    if(url.protocol!=='file:')return originalFetch(input,init);
    const base=new URL('./',location.href);
    if(!url.pathname.startsWith(base.pathname))return Promise.reject(Error('Arquivo fora do aplicativo'));
    let path;
    try{path=decodeURIComponent(url.pathname.slice(base.pathname.length));}catch{return Promise.reject(Error('Arquivo inválido'));}
    if(path==='index-version.json'){
      const manual=checked;checked=true;
      return request({op:'check',manual}).then(result=>response(JSON.stringify({version:result.version}),'application/json'));
    }
    if(path==='index.html'&&url.searchParams.has('v')){
      return request({op:'preview',version:Number(url.searchParams.get('v'))}).then(result=>response(result.text,'text/html; charset=utf-8'));
    }
    return request({op:'read',path}).then(result=>response(result.text,result.mime));
  };
  // The web app already controls dark, light and system themes.
  function reportTheme(){
    request({op:'theme',light:document.documentElement?.getAttribute('data-theme')==='light'}).catch(()=>{});
  }
  function watchTheme(){
    if(!document.documentElement)return;
    reportTheme();
    new MutationObserver(reportTheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  }
  if(document.documentElement)watchTheme();
  else document.addEventListener('DOMContentLoaded',watchTheme,{once:true});
})(window);
