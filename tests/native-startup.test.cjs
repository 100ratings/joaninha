const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const script=html.match(/<script id="native-layout-startup">([\s\S]*?)<\/script>/)[1];
function mock({native=true,portrait=true,anchor=true}={}){
 const classes=new Set(), events={},frames=new Map(),timers=new Map();
 let next=0,top=0,bottom=0,header=41,composer=896-30,removed=false;
 const probe={setAttribute(){},style:{},remove(){removed=true}};
 const doc={
  documentElement:{classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}},
  body:{appendChild(x){assert.equal(x,probe)}},
  getElementById:id=>anchor?{getBoundingClientRect:()=>id==='header'?{top:header}:{bottom:composer}}:null,
  createElement:()=>probe,addEventListener:(name,fn)=>{events[name]=fn}
 };
 vm.runInNewContext(script,{
  window:{__joaninhaNativeWorker:native?{}:undefined,matchMedia:()=>({matches:portrait})},document:doc,
  getComputedStyle:()=>({paddingTop:top+'px',paddingBottom:bottom+'px'}),
  requestAnimationFrame:fn=>{frames.set(++next,fn);return next},cancelAnimationFrame:id=>frames.delete(id),
  setTimeout:(fn,ms)=>{assert.equal(ms,350);timers.set(++next,fn);return next},clearTimeout:id=>timers.delete(id)
 });
 return {pending:()=>classes.has('native-layout-pending'),start:()=>events.DOMContentLoaded?.(),events,frames,timers,
  tick(t,b,h=t,c=896-b){top=t;bottom=b;header=h;composer=c;const batch=[...frames.values()];frames.clear();batch.forEach(f=>f());},
  timeout(){[...timers.values()].forEach(fn=>fn())},removed:()=>removed};
}
test('native portrait hides only provisional first frames and disables the initial composer movement',()=>{
 assert.match(html,/html\.native-layout-pending #app\s*\{\s*opacity:0!important/);
 assert.match(html,/html\.native-layout-pending #composer\s*\{\s*transition:none!important/);
 const r=mock();assert(r.pending());r.start();
 r.tick(0,0,41,866);assert(r.pending());
 r.tick(47,0,47,866);assert(r.pending());
 r.tick(47,34,47,862);assert(r.pending());
 r.tick(47,34,47,862);assert(!r.pending());assert(r.removed());
 assert.equal(r.frames.size,0);assert.equal(r.timers.size,0);
});
test('a changing composer or header delays reveal even after safe areas are provided',()=>{
 const r=mock();r.start();r.tick(47,34,41,866);assert(r.pending());
 r.tick(47,34,47,863);assert(r.pending());
 r.tick(47,34,47,862);assert(r.pending());
 r.tick(47,34,47,862);assert(!r.pending());
});
test('zero and fluctuating insets cannot reveal early; fallback is bounded',()=>{
 const r=mock();r.start();r.tick(0,34,41,862);r.tick(0,34,41,862);assert(r.pending());
 r.tick(47,34);r.tick(0,34);r.tick(47,34);assert(r.pending());
 r.timeout();assert(!r.pending());assert(r.removed());
});
test('PWA layout is not gated, landscape and missing elements release immediately',()=>{
 const pwa=mock({native:false});assert(!pwa.pending());assert.deepEqual(Object.keys(pwa.events),[]);
 for(const opts of [{portrait:false},{anchor:false}]){
  const r=mock(opts);r.start();assert(!r.pending());assert.equal(r.frames.size,0);
 }
});
test('temporary chat SVG does not fade on initial render, but still fades on mode changes',()=>{
 const rules=[...html.matchAll(/([^{}]+)\{\s*animation:motion2Fade\s+\.34s\s+ease\s+both\s*\}/g)];
 assert.equal(rules.length,1);
 const selectors=rules[0][1].replace(/\/\*[\s\S]*?\*\//g,'').split(',').map(x=>x.trim());
 assert.deepEqual(selectors,[
  '#app.temp-chat-motion-ready #top-home-right .temp-bubble',
  '#app.temp-chat-motion-ready #top-home-right .temp-check'
 ]);
 assert.match(html,/<div id="app" class="scene-home">/);
 const fn=html.match(/ function setTemporaryChat\(active\)\{[\s\S]*?\n \}/)[0];
 const classes=new Set(['scene-home']);
 const context={
  temporaryChat:false,app:{classList:{add:x=>classes.add(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)}},
  $:()=>({setAttribute(){}}),setSecretMode(){},setDoubleForceEnabled(){},draft:'',caretPos:0,
  updateComposer(){},diag:{event(){}}
 };
 vm.createContext(context);
 vm.runInContext(fn,context);
 assert(!classes.has('temp-chat-motion-ready'));
 vm.runInContext('setTemporaryChat(false)',context);
 assert(!classes.has('temp-chat-motion-ready'));
 vm.runInContext('setTemporaryChat(true)',context);
 assert(classes.has('temp-chat-motion-ready'));
 assert(classes.has('temporary-chat'));
 vm.runInContext('setTemporaryChat(false)',context);
 assert(classes.has('temp-chat-motion-ready'));
 assert(!classes.has('temporary-chat'));
});
