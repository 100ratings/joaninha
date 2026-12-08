'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const W=require('../joaninha-palavras.js');
const N=W.COUNT, H=20.375;
const original=Array.from({length:N},(_,i)=>'•  Original '+i).join('\n');
const phaseA=Array.from({length:N},(_,i)=>'•  Fase A '+i).join('\n');
const phaseB=Array.from({length:N},(_,i)=>'•  Fase B '+i).join('\n');
const clean=Array.from({length:N},(_,i)=>'•  Final '+i).join('\n');
function fixture({initialGesture={},initialTop=2000,wrongHeight=false,phases=[phaseA,phaseB]}={}){
 const saved={document:global.document,performance:global.performance,setTimeout:global.setTimeout,clearTimeout:global.clearTimeout,requestAnimationFrame:global.requestAnimationFrame,cancelAnimationFrame:global.cancelAnimationFrame};
 const timers=new Map(),frames=new Map(),states=[],metrics={writes:0,created:0,completes:0};
 let now=0,id=0,permitted=true;
 const scroller={scrollTop:initialTop,height:680,handlers:new Map(),getBoundingClientRect(){return {top:0,bottom:this.height,height:this.height};}};
 function eventMethods(o){
  o.addEventListener=(name,fn)=>{if(!o.handlers.has(name))o.handlers.set(name,new Set());o.handlers.get(name).add(fn);};
  o.removeEventListener=(name,fn)=>o.handlers.get(name)?.delete(fn);
  o.emit=(name,event={})=>{for(const fn of [...(o.handlers.get(name)||[])])fn(event);};
  return o;
 }
 eventMethods(scroller);
 const node=v=>({get data(){return v;},set data(next){metrics.writes++;v=next;}});
 const make=()=>{metrics.created++;return {children:[],className:'',attrs:new Map(),style:{},
  getBoundingClientRect(){return {top:120-scroller.scrollTop,height:N*H+(wrongHeight&&this.className==='words-buffer'?10:0)};},
  appendChild(x){this.children.push(x);},replaceChildren(...xs){this.children=xs;},
  contains(x){return this.children.includes(x);},removeChild(x){this.children=this.children.filter(y=>y!==x);},
  setAttribute(k,v){this.attrs.set(k,v);},removeAttribute(k){this.attrs.delete(k);},
 };};
 const target=make();let cls=new Set();
 target.classList={add:k=>cls.add(k),remove:k=>cls.delete(k),contains:k=>cls.has(k)};
 global.document={createElement:make,createTextNode:node};
 global.performance={now:()=>now};
 global.setTimeout=(fn,ms)=>{timers.set(++id,{at:now+ms,fn});return id;};
 global.clearTimeout=k=>timers.delete(k);
 global.requestAnimationFrame=fn=>{frames.set(++id,fn);return id;};
 global.cancelAnimationFrame=k=>frames.delete(k);
 const prepared={quantity:N,original,phases,clean};
 const mounted=W.mount({prepared,scroller,target,initialGesture,allowed:()=>permitted,onStateChange:(...s)=>states.push(s),onComplete:()=>metrics.completes++});
 function tick(ms){const end=now+ms;while(timers.size){const [k,t]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(t.at>end)break;now=t.at;timers.delete(k);t.fn();}now=end;}
 const active=()=>target.children.find(x=>x.className==='words-content');
 const hidden=()=>target.children.find(x=>x.className==='words-buffer');
 const all=()=>active().children[0].data;
 const visible=()=>{const top=scroller.scrollTop-120;const start=Math.max(0,Math.floor(top/H));const end=Math.max(0,Math.min(N,Math.ceil((top+scroller.height)/H)));return all().split('\n').slice(start,end);};
 const at=()=>Math.max(0,Math.floor((scroller.scrollTop-120)/H));
 const move=dy=>{scroller.scrollTop=Math.max(0,Math.min(N*H+120-scroller.height,scroller.scrollTop+dy));scroller.emit('scroll');};
 const wheel=dy=>{scroller.emit('wheel');move(dy);};
 const touchStart=()=>scroller.emit('touchstart',{touches:[{}]});
 const touchEnd=()=>scroller.emit('touchend',{touches:[]});
 const point=(index)=>all().split('\n')[index];
 const assertVisibleUnchanged=(before,offset)=>{const after=visible(),n=at();for(let i=0;i<before.length;i++)if(offset+i>=n&&offset+i<n+after.length)assert.equal(after[offset+i-n],before[i]);};
 const run=fn=>{try{fn();}finally{mounted.dispose();Object.assign(global,saved);}};
 return {scroller,target,states,metrics,timers,frames,mounted,tick,all,active,hidden,visible,at,point,move,wheel,touchStart,touchEnd,assertVisibleUnchanged,run,allow:v=>{permitted=v;}};
}
test('V186 arms after three seconds, keeps each visible word, preloads new words and never advances on a short swipe',()=>{
 const f=fixture();f.run(()=>{
  f.tick(9000);assert.equal(f.mounted.state,'preview');assert.equal(f.all(),original);
  f.wheel(25);f.tick(2000);f.wheel(-5);const before=f.visible(),offset=f.at();
  f.tick(2999);assert.equal(f.mounted.state,'preview');assert.equal(f.all(),original);
  f.tick(1);assert.equal(f.mounted.state,'armed');assert.deepEqual(f.visible(),before);
  assert.equal(f.point(0),'•  Fase A 0');assert.equal(f.hidden().children[0].data,phaseA);
  const staged=f.active(),writes=f.metrics.writes,created=f.metrics.created;
  f.wheel(1);assert.equal(f.mounted.state,'transition');f.assertVisibleUnchanged(before,offset);
  f.tick(12000);assert.equal(f.mounted.state,'transition');assert.equal(f.active(),staged);
  assert.equal(f.metrics.writes,writes);assert.equal(f.metrics.created,created);
  assert.equal(f.states.at(-1)[0],'transition');
  f.wheel(100);f.assertVisibleUnchanged(before,offset);
  f.tick(3000);assert.equal(f.mounted.state,'transition');
  f.wheel(-100);f.assertVisibleUnchanged(before,offset);
  f.tick(3000);assert.equal(f.mounted.state,'transition');
  // Finish in the reverse direction: no old visible word may change.
  const beforeFinish=f.visible(),beforeAt=f.at();
  f.wheel(-950);assert.equal(f.mounted.state,'running');assert.equal(f.all(),phaseA);
  f.assertVisibleUnchanged(beforeFinish,beforeAt);
  assert.equal(f.metrics.writes,writes);assert.equal(f.metrics.created,created);
  f.tick(2999);assert.equal(f.mounted.state,'running');
  const a=f.visible();f.tick(1);assert.equal(f.mounted.state,'ready');assert.deepEqual(f.visible(),a);
  assert.equal(f.hidden().children[0].data,phaseB);
 });
});
test('V186 only advances once per phase; countdown restarts after movement, and final random restores offscreen',()=>{
 const f=fixture();f.run(()=>{
  f.wheel(15);f.tick(3000);
  f.touchStart();f.move(1000);assert.equal(f.mounted.state,'running');
  assert.equal(f.all(),phaseA);f.tick(8000);assert.equal(f.mounted.state,'running');
  f.touchEnd();f.tick(2000);f.wheel(-20);f.tick(2999);assert.equal(f.mounted.state,'running');
  f.tick(1);assert.equal(f.mounted.state,'ready');
  const a=f.visible(),aAt=f.at();f.wheel(2);f.assertVisibleUnchanged(a,aAt);
  assert.equal(f.mounted.state,'transition');f.tick(6000);assert.equal(f.mounted.state,'transition');
  f.wheel(1000);assert.equal(f.all(),phaseB);assert.equal(f.mounted.state,'running');f.tick(3000);
  assert.deepEqual(f.states.at(-1),['ready',true]);const b=f.visible(),bAt=f.at();
  f.wheel(2);f.assertVisibleUnchanged(b,bAt);assert.equal(f.mounted.state,'transition');assert.equal(f.metrics.completes,0);
  f.tick(9000);assert.equal(f.metrics.completes,0);
  f.wheel(-1000);assert.equal(f.all(),clean);assert.equal(f.mounted.state,'complete');assert.equal(f.metrics.completes,1);
  f.tick(200);assert.equal(f.target.children.length,1);f.wheel(3000);f.tick(10000);
  assert.equal(f.all(),clean);assert.equal(f.metrics.completes,1);
  assert.equal(f.timers.size,0);
  f.mounted.dispose();assert.equal(f.all(),clean);
 });
});
test('V186 pre-layout failure is safe, no visible switch, no indicator arm and no phase skips',()=>{
 const f=fixture({wrongHeight:true});f.run(()=>{
  f.wheel(30);f.tick(3000);assert.equal(f.mounted.state,'preview');assert.equal(f.all(),original);
  f.wheel(1000);f.tick(3000);assert.equal(f.mounted.state,'preview');assert.equal(f.all(),original);
  assert.equal(f.hidden(),undefined);assert.equal(f.metrics.completes,0);
 });
});
test('V186 handles top and bottom boundaries and completes with exactly one viewport clear',()=>{
 for(const top of [0,N*H+120-680]){
  const f=fixture({initialTop:top,phases:[phaseA]});f.run(()=>{
   const d=top===0?1:-1;
   f.wheel(d*20);const before=f.visible();f.tick(3000);
   assert.equal(f.mounted.state,'armed');assert.deepEqual(f.visible(),before);
   f.wheel(d*900);assert.equal(f.mounted.state,'running');assert.equal(f.all(),phaseA);
   f.tick(3000);assert.equal(f.mounted.state,'ready');
   f.wheel(-d*900);assert.equal(f.all(),clean);assert.equal(f.metrics.completes,1);
  });
 }
});
test('V186 preserves actual words after viewport resize, re-evaluates protected range and restores safely on cancel',()=>{
 const f=fixture();f.run(()=>{
  f.wheel(10);f.tick(160);f.scroller.height=790;const before=f.visible();f.tick(2840);
  assert.deepEqual(f.visible(),before);assert.equal(f.mounted.state,'armed');
  f.wheel(5);assert.equal(f.mounted.state,'transition');f.mounted.dispose();
  assert.equal(f.all(),original);assert.equal(f.target.children.length,1);assert.equal(f.timers.size,0);
  assert.equal(f.frames.size,0);
  for(const handlers of f.scroller.handlers.values())assert.equal(handlers.size,0);
 });
});
