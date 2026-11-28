'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf(" const historyHost=$('turnHistory'),activeTurn="),html.indexOf(' function archiveCurrentTurn(){'));
function harness({viewport=926,padding=106,bottom=135,history=2500,replyHeight=120,start=120}={}){
 let top=start,now=0,id=0,height=replyHeight;
 const frames=new Map(),handlers=new Map();
 const activeTurn={getBoundingClientRect:()=>({top:padding+history-top})};
 const scroller={clientHeight:viewport,
  get scrollHeight(){return Math.ceil(padding+history+Math.max(height,viewport-padding-bottom+1)+bottom)},
  get scrollTop(){return top},
  set scrollTop(v){top=Math.max(0,Math.min(v,this.scrollHeight-this.clientHeight))},
  getBoundingClientRect:()=>({top:0}),
  addEventListener:(type,fn)=>handlers.set(type,fn)};
 const c=vm.createContext({scroller,$:name=>name==='activeTurn'?activeTurn:{},
  getComputedStyle:()=>({paddingTop:padding+'px'}),
  performance:{now:()=>now},requestAnimationFrame:fn=>{frames.set(++id,fn);return id},
  cancelAnimationFrame:f=>frames.delete(f)});
 vm.runInContext(source+';this.focus=focusFollowupTurn;this.settle=settleFollowupScroll;this.target=followupScrollTarget;',c);
 return {c,scroller,handlers,frames,
  tick(t){now=t;const batch=[...frames.values()];frames.clear();for(const fn of batch)fn(now)},
  setHeight(h){height=h},
  get y(){return activeTurn.getBoundingClientRect().top}};
}
test('the next turn reserves viewport height before generation and reaches the same stable anchor at any screen size',()=>{
 assert.match(html,/#activeTurn\.followup\{display:flow-root;min-height:max\(0px,calc\(var\(--app-h\) - var\(--thread-top\) - var\(--thread-bottom\) \+ 1px\)\)\}/);
 assert.match(html,/archiveCurrentTurn\(\);\s*activeTurn\.classList\.toggle\('followup',historyHost\.children\.length>0\)/);
 assert.match(html,/<div id="turnHistory"><\/div>\s*<div id="activeTurn">\s*<div id="bubble-row">/);
 for(const opts of [{},{viewport:667,padding:106,bottom:135},{viewport:390,padding:72,bottom:135},{history:260000}]){
  const r=harness(opts),goal=r.c.target(),initial=r.scroller.scrollTop;
  r.c.focus();assert.equal(r.scroller.scrollTop,initial);
  r.tick(110);const a=r.scroller.scrollTop;
  r.tick(240);const b=r.scroller.scrollTop;
  assert.ok(initial<a&&a<b&&b<goal);
  r.tick(420);assert.equal(r.scroller.scrollTop,goal);
  const anchor=r.y;
  for(const height of [0,24,3000,250000,100,150]){r.setHeight(height);assert.equal(r.y,anchor);}
  assert.equal(anchor,opts.padding??106);assert.equal(r.frames.size,0);
 }
});
test('touch, pointer and wheel cancel smooth scrolling without snapping or changing history',()=>{
 for(const gesture of ['touchstart','pointerdown','wheel']){
  const r=harness();
  r.c.focus();r.tick(100);const at=r.scroller.scrollTop;
  r.handlers.get(gesture)();r.tick(420);r.c.settle();
  assert.equal(r.scroller.scrollTop,at);assert.equal(r.frames.size,0);
 }
});
test('if rendering is delayed, settle only an active automatic scroll before either list reveal',()=>{
 const r=harness();r.c.focus();r.tick(100);r.c.settle();
 assert.equal(r.y,106);assert.equal(r.frames.size,0);
 r.scroller.scrollTop=500;r.c.settle();assert.equal(r.scroller.scrollTop,500);
 assert.match(html,/settleFollowupScroll\(\);\s*showScene\('list'\);[\s\S]*?openingWordList=JoaninhaWords\.reveal/);
 assert.match(html,/settleFollowupScroll\(\);\s*showScene\('list'\);[\s\S]*?openingReplyList=revealReplyOpening/);
 assert.match(html,/function cancelReply\(\)\{[\s\S]*?cancelFollowupScroll\(\)/);
});
test('only followups animate scrolling; first question, home reset and history restore keep their existing behavior',()=>{
 assert.match(html,/if\(activeTurn\.classList\.contains\('followup'\)\)focusFollowupTurn\(\);\s*else focusActiveTurn\(\);/);
 assert.match(html,/#activeTurn\{display:contents\}/);
 assert.equal((html.match(/activeTurn\.classList\.remove\('followup'\)/g)||[]).length,2);
});
test('the jump control is enabled during a list opening only when the scroll range warrants it',()=>{
 const fn=html.match(/ function refreshJump\(\)\{[\s\S]*?\n \}/)[0];
 let visible,scroller={scrollHeight:2300,scrollTop:0,clientHeight:926};
 const c=vm.createContext({scroller,scene:'list',openingWordList:{},openingReplyList:{},
  jump:{classList:{remove:()=>visible=false,toggle:(name,val)=>visible=val}}});
 vm.runInContext(fn+';refreshJump();',c);assert.equal(visible,true);
 scroller.scrollTop=1374;vm.runInContext('refreshJump()',c);assert.equal(visible,false);
 c.scene='thinking';scroller.scrollTop=0;vm.runInContext('refreshJump()',c);assert.equal(visible,false);
});
