const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const code=fs.readFileSync(__dirname+'/NativeBridge.js','utf8');
function runtime({reject}={}){
 const calls=[], persisted=[], outbound=[];
 const handlers={
  nativeRuntime:{postMessage:async payload=>{
   calls.push(payload);
   if(reject===payload.op)throw Error('failure');
   if(payload.op==='check')return {version:164,current:163};
   if(payload.op==='preview')return {text:'const GPT_TEST_VERSION = 164;'};
   if(payload.op==='read')return {text:'Maçã\nBanana',mime:'text/plain; charset=utf-8'};
   if(payload.op==='inject')return {text:'{"value":"test"}'};
   if(payload.op==='status')return {ready:true,version:163,stagingProtocol:2};
   if(payload.op==='stage'||payload.op==='activate')return {ready:true,version:payload.version};
   return {};
  }},
  persist:{postMessage:o=>persisted.push({...o})}
 };
 const doc={documentElement:{getAttribute:()=>null},addEventListener(){}};
 const w={webkit:{messageHandlers:handlers},__joaninhaSaved:{old:'keep'},fetch:async(...args)=>{outbound.push(args);return new Response('network')}};
 const ctx={window:w,navigator:{},document:doc,location:{href:'file:///app/web/index.html'},
   URL,Response,MutationObserver:class{observe(){}},Promise};
 vm.runInNewContext(code,ctx);
 const op=(type,version)=>new Promise(resolve=>w.__joaninhaNativeWorker.controller.postMessage({type,version},[{postMessage:resolve}]));
 return {w,calls,persisted,outbound,op,ctx};
}
test('native offline TXT reads preserve accented text and query strings',async()=>{
 const r=runtime();
 assert.equal(await (await r.w.fetch('./chat-test-gpt-2-listas/animais.txt?v=163&offline=1')).text(),'Maçã\nBanana');
 assert.equal(r.calls.at(-1).path,'chat-test-gpt-2-listas/animais.txt');
 assert.equal(r.outbound.length,0);
});
test('first check is startup, second is manual, preview is pinned to numeric version',async()=>{
 const r=runtime();
 assert.equal((await (await r.w.fetch('./index-version.json?ts=1')).json()).version,164);
 assert.equal(r.calls.at(-1).manual,false);
 await r.w.fetch('./index-version.json?ts=2');
 assert.equal(r.calls.at(-1).manual,true);
 assert.match(await (await r.w.fetch('./index.html?v=164')).text(),/164/);
 assert.equal(r.calls.at(-1).version,164);
});
test('offline worker separates readiness, download, activation and reload',async()=>{
 const r=runtime();
 assert.equal((await r.op('STATUS')).ready,true);
 assert.equal((await r.op('DOWNLOAD_UPDATE',164)).version,164);
 assert.equal((await r.op('ACTIVATE_UPDATE',164)).version,164);
 await r.w.__joaninhaNativeReload();
 assert.deepEqual(r.calls.slice(-4).map(c=>c.op),['status','stage','activate','reload']);
});
test('failed stage does not activate or reload',async()=>{
 const r=runtime({reject:'stage'});
 assert.equal((await r.op('DOWNLOAD_UPDATE',164)).ok,false);
 assert(!r.calls.some(c=>c.op==='activate'||c.op==='reload'));
});
test('storage fallback retains settings and mirrors writes',()=>{
 const r=runtime();
 assert.equal(r.w.localStorage.getItem('old'),'keep');
 r.w.localStorage.setItem('new','save');
 assert.deepEqual(r.persisted.at(-1),{old:'keep',new:'save'});
 r.w.localStorage.removeItem('old');
 assert.deepEqual(r.persisted.at(-1),{new:'save'});
});
test('blocks requests outside the current file directory',async()=>{
 const r=runtime();
 await assert.rejects(r.w.fetch('../other.txt'));
 assert.equal(r.outbound.length,0);
});
test('existing on-demand network integration is bridged only for its exact URL',async()=>{
 const r=runtime();
 assert.equal((await (await r.w.fetch('https://11z.co/_w/5156/selection')).json()).value,'test');
 assert.equal(r.calls.at(-1).op,'inject');
 await r.w.fetch('https://example.com/');
 assert.equal(r.outbound.length,1);
});
