'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf(' let joaninhaFade=null;'),html.indexOf(' function setWordListIndicator('));
class Element {
 constructor(top=0,bottom=800){
  this.bounds={top,bottom,height:bottom-top,left:0,right:428,width:428};
  this.children=[];this.dataset={};this.textContent='';this.handlers=new Map();
  const values=new Map();this.style={setProperty:(key,value)=>values.set(key,value),getPropertyValue:key=>values.get(key)||'',removeProperty:key=>values.delete(key)};
  const classes=this.classes=new Set();
  this.classList={add:(...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),contains:n=>classes.has(n)};
 }
 get textContent(){return this.children.length?this.children.map(n=>n.textContent).join(''):this.text;}
 set textContent(value){this.text=value;this.children=[];}
 get className(){return [...this.classes].join(' ');}
 set className(value){this.classes.clear();for(const name of value.split(/\s+/))if(name)this.classes.add(name);}
 replaceChildren(...children){this.children=children;this.text='';}
 appendChild(child){this.children.push(child);}
 getBoundingClientRect(){return this.bounds;}
 addEventListener(type,fn){if(!this.handlers.has(type))this.handlers.set(type,new Set());this.handlers.get(type).add(fn);}
 removeEventListener(type,fn){this.handlers.get(type)?.delete(fn);}
 emit(type,event){for(const fn of [...(this.handlers.get(type)||[])])fn(event);}
 querySelector(selector){return selector==='.word'?this.children[1]:selector==='.joaninha-emoji'?this.children.find(n=>n.classList?.contains('joaninha-emoji'))??null:selector==='.joaninha-emoji-body'?this.children.find(n=>n.classList?.contains('joaninha-emoji-body'))??null:null;}
}
function setup({position=98,category='animais',forced=true,item='Joaninha 🐞',marker=true,allowed=true,scene='end',vibration=null,native=false,direct=false}={}){
 let now=0,seq=0;const timers=new Map(),frames=new Map();
 const window=new Element(),document=new Element();
 const vibrationCalls=[],nativeCalls=[];
 if(native)window.__joaninhaNativeHaptic=action=>nativeCalls.push(action);
 if(direct)window.webkit={messageHandlers:{joaninhaHaptics:{postMessage:payload=>{nativeCalls.push(payload.action);return {ok:true,version:2,mode:'coreHaptics',supported:true};}}}};
 if(vibration!==null)window.navigator={vibrate:pattern=>{vibrationCalls.push(pattern);if(vibration==='throw')throw Error('unavailable');return vibration;}};
 document.hidden=false;document.body=new Element();document.createElement=()=>new Element();document.createTextNode=text=>({textContent:text});
 window.visualViewport=new Element();window.visualViewport.offsetTop=0;window.visualViewport.height=800;window.visualViewport.offsetLeft=0;window.visualViewport.width=428;
 const scroller=new Element(),header=new Element(0,85),composer=new Element(700,760),target=new Element();
 const ordered=Array.from({length:100},(_,i)=>'animal '+(i+1));ordered[position-1]=item;
 const active={category,gridApplied:forced,forcePosition:position,quantity:100,items:[item],ordered,token:1};
 for(let i=0;i<100;i++){
  const row=new Element(1000+i*21,1021+i*21);
  const number=new Element(),word=new Element();
  number.textContent=(i+1)+'.';word.textContent=ordered[i];
  if(marker&&i===position-1)row.dataset.forceIndex=String(position);
  row.children=[number,word];target.children.push(row);
 }
 const context=vm.createContext({window,document,scroller,composer,list:target,activeGridList:active,replyToken:1,scene,
  keyboard:!allowed,drawer:false,peekPanelOpen:false,gridSettingsOpen:false,themePicker:{hidden:true},$:()=>header,
  requestAnimationFrame:fn=>{frames.set(++seq,fn);return seq;},cancelAnimationFrame:id=>frames.delete(id),
  setTimeout:(fn,ms)=>{timers.set(++seq,{at:now+ms,fn});return seq;},clearTimeout:id=>timers.delete(id)});
 vm.runInContext(source+'\nthis.controller=()=>joaninhaFade; this.hapticStats=()=>joaninhaHapticStats;',context);
 const tick=ms=>{const end=now+ms;while(timers.size){const [id,t]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(t.at>end)break;now=t.at;timers.delete(id);t.fn();}now=end;};
 const flush=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn(now);}};
 const place=(i,top,bottom=top+21)=>{target.children[i-1].bounds={top,bottom,height:bottom-top};};
 const scroll=()=>{scroller.emit('scroll');flush();};
 const word=i=>target.children[i-1].children[1];
 const emoji=i=>word(i).querySelector('.joaninha-emoji');
 const faded=i=>!!(emoji(i)?.classList.contains('joaninha-walking')||emoji(i)?.classList.contains('joaninha-vanished'));
 const sync=()=>{context.syncJoaninhaFade();flush();};
 const move=next=>{
  const old=active.forcePosition,other=active.ordered[next-1];
  active.ordered[old-1]=other;active.ordered[next-1]=active.items[0];
  word(old).textContent=other;word(next).textContent=active.items[0];
  delete target.children[old-1].dataset.forceIndex;target.children[next-1].dataset.forceIndex=String(next);
  active.forcePosition=next;active.gridApplied=true;sync();
 };
 return {active,target,context,scroller,window,document,timers,frames,tick,flush,place,scroll,word,emoji,faded,sync,move,vibrationCalls,nativeCalls,
  stop:()=>context.stopJoaninhaFade(), controller:()=>context.controller()};
}
test('only actual primary ladybug force in original animais catalog is eligible',()=>{
 for(const options of [{category:'animaisaleatorios'},{category:'palavrasaleatorias'},{category:'musicas'},
  {forced:false},{item:'Gato 🐱'},{item:'Veado 🦌'},{item:'Joaninha grande'},{item:'Joaninha'},{marker:false},{scene:'list'}]){
  const f=setup(options);f.place(98,200);f.sync();f.scroll();f.tick(20000);
  assert.equal(f.controller(),null,JSON.stringify(options));assert.equal(f.timers.size,0);assert.equal(f.frames.size,0);
  assert.equal(f.faded(98),false);
 }
 const f=setup();f.active.ordered[97]='Gato 🐱';f.place(98,200);f.sync();assert.equal(f.controller(),null);
});
test('five consecutive seconds of full visibility, resets offscreen but not while still visible',()=>{
 const f=setup();f.sync();assert.equal(f.emoji(98).textContent,'🐞');assert.equal(f.word(98).children[0].textContent,'Joaninha ');assert.equal(f.faded(98),false);f.tick(20000);assert.equal(f.timers.size,0);
 f.place(98,75,96);f.scroll();assert.equal(f.timers.size,0); // covered by header
 f.place(98,690,711);f.scroll();assert.equal(f.timers.size,0); // covered by composer
 f.place(98,200);f.scroll();assert.equal(f.timers.size,1);
 f.tick(2000);f.place(98,1000);f.scroll();assert.equal(f.timers.size,0);
 f.tick(6000);assert.equal(f.faded(98),false);f.place(98,400);f.scroll();
 f.tick(2000);f.place(98,250);f.scroll();assert.equal(f.timers.size,1);
 f.tick(2999);assert.equal(f.faded(98),false);f.tick(1);assert.equal(f.faded(98),true);
 assert.ok(f.emoji(98).classList.contains('joaninha-walking'));
 assert.equal(f.word(98).classList.contains('joaninha-walking'),false);
 assert.equal(f.word(98).children[0].textContent,'Joaninha ');
 assert.equal(f.target.children[97].children[0].textContent,'98.');
 assert.equal(f.word(98).textContent,'Joaninha 🐞');
 assert.equal(f.target.children.length,100);
 for(let i=1;i<=100;i++)if(i!==98){assert.equal(f.faded(i),false);assert.equal(f.emoji(i),null);}
 f.place(98,1000);f.scroll();f.tick(10000);f.place(98,200);f.scroll();
 assert.equal(f.faded(98),true);assert.equal(f.timers.size,0);assert.equal(f.frames.size,0);
 assert.equal(f.emoji(98).style.getPropertyValue('--joaninha-distance'),'444px');
 const outer=f.emoji(98);
 outer.emit('animationend',{target:outer.children[0],animationName:'joaninhaSteps'});assert.ok(outer.classList.contains('joaninha-walking'));
 outer.emit('animationend',{target:outer,animationName:'joaninhaWalk'});
 assert.ok(outer.classList.contains('joaninha-vanished'));assert.ok(!outer.classList.contains('joaninha-walking'));
 assert.equal(outer.style.getPropertyValue('--joaninha-distance'),'');
 for(const handlers of f.scroller.handlers.values())assert.equal(handlers.size,0);
});
test('already visible force, first and last positions, and hidden page handling',()=>{
 for(const position of [1,2,50,99,100]){
  const f=setup({position});f.place(position,200);f.document.hidden=true;f.sync();f.tick(6000);
  assert.equal(f.faded(position),false);
  f.document.hidden=false;f.document.emit('visibilitychange');f.scroll(); // flush any pending frame
  f.tick(4999);assert.equal(f.faded(position),false);f.tick(1);assert.equal(f.faded(position),true);
 }
});
test('cancelling or starting another conversation clears pending timer and observers',()=>{
 const f=setup();f.place(98,200);f.sync();f.tick(1000);f.stop();f.tick(10000);
 assert.equal(f.faded(98),false);assert.equal(f.timers.size,0);assert.equal(f.frames.size,0);
 const second=setup();second.sync();second.stop();second.place(98,200);second.scroll();second.tick(10000);
 assert.equal(second.faded(98),false);
});
test('Grid force movement does not hide another animal or restart a triggered effect',()=>{
 const f=setup({forced:false});f.sync();assert.equal(f.controller(),null);
 f.place(98,200);f.move(98);f.tick(2000);f.move(80);f.tick(6000);
 assert.equal(f.faded(80),false);assert.equal(f.faded(98),false);
 f.place(80,200);f.scroll();f.tick(4999);assert.equal(f.faded(80),false);
 f.tick(1);assert.equal(f.faded(80),true);assert.equal(f.faded(98),false);
 f.move(45);assert.equal(f.faded(80),false);assert.equal(f.faded(45),true);
 assert.ok(f.emoji(45).classList.contains('joaninha-vanished'));
 assert.equal(f.emoji(80),null);assert.equal(f.word(45).children[0].textContent,'Joaninha ');
 assert.equal(f.timers.size,0);
});
test('layout shifts and a hidden app break the five-second visibility period',()=>{
 const f=setup({position:13});f.place(13,200);f.sync();f.tick(2500);
 f.place(13,710);f.flush();assert.equal(f.timers.size,0);f.tick(6000);assert.equal(f.faded(13),false);
 f.place(13,200);f.scroll();f.tick(2500);f.document.hidden=true;f.document.emit('visibilitychange');
 assert.equal(f.timers.size,0);f.tick(3000);f.document.hidden=false;f.document.emit('visibilitychange');f.flush();
 f.tick(4999);assert.equal(f.faded(13),false);f.tick(1);assert.equal(f.faded(13),true);
});
test('walk translates and wobbles only the emoji, then clips outside the right edge, without a fade',()=>{
 assert.match(html,/#list \.word \.joaninha-emoji\.joaninha-walking\{[^}]*animation:joaninhaWalk var\(--joaninha-duration,4\.4s\) linear both\}/);
 assert.match(html,/@keyframes joaninhaWalk\{[\s\S]*?100%\{transform:translate3d\(var\(--joaninha-distance\),0,0\) rotate\(55deg\);visibility:hidden\}/);
 assert.match(html,/@keyframes joaninhaSteps\{[\s\S]*?rotate\(4deg\)/);
 assert.doesNotMatch(html,/joaninhaEmojiDisappear|\.word\.joaninha-(?:walking|vanished)/);
 assert.match(html,/#more circle:first-child\{opacity:1;transition:none\}/);
 assert.doesNotMatch(source,/scrollTop\s*=/);
 assert.match(source,/word.replaceChildren\(document.createTextNode\(parts\[1\]\),emoji\)/);
 assert.match(html,/function cancelReply\(\)\{[\s\S]{0,150}stopJoaninhaFade\(\)/);
 assert.match(html,/function startReply\([^)]*\)\{\s*const token=\+\+replyToken;\s*stopJoaninhaFade\(\)/);
 assert.match(html,/openingReplyList=null;\s*if\(token!==replyToken\)return;\s*timer=null;showScene\('end'\);[^\n]+\n\s*syncJoaninhaFade\(\)/);
});

test('wandering path has meaningful vertical motion, a backtrack, turns and tiny steps',()=>{
 const f=setup();f.place(98,200);f.sync();
 f.emoji(98).bounds={top:200,bottom:221,left:130,right:151,width:21,height:21};
 f.tick(5000);const emoji=f.emoji(98);
 assert.equal(emoji.style.getPropertyValue('--joaninha-up'),'-46px');
 assert.equal(emoji.style.getPropertyValue('--joaninha-down'),'42px');
 assert.equal(emoji.style.getPropertyValue('--joaninha-distance'),'314px');
 assert.equal(emoji.style.getPropertyValue('--joaninha-duration'),'4540ms');
 const path=html.slice(html.indexOf('@keyframes joaninhaWalk'),html.indexOf('@keyframes joaninhaSteps'));
 assert.match(path,/23%[^}]*\* \.14\),var\(--joaninha-up\)/);
 assert.match(path,/35%[^}]*\* \.10\),calc\(var\(--joaninha-down\)/);
 assert.match(path,/46%[^}]*var\(--joaninha-down\)/);
 assert.match(path,/rotate\(165deg\)/);
 emoji.emit('animationend',{target:emoji,animationName:'joaninhaWalk'});
 assert.equal(emoji.style.getPropertyValue('--joaninha-up'),'');
 assert.equal(emoji.style.getPropertyValue('--joaninha-down'),'');
 const edge=setup();edge.place(98,85);edge.sync();
 edge.emoji(98).bounds={top:86,bottom:106,left:130,right:151,width:21,height:20};
 edge.tick(5000);assert.equal(edge.emoji(98).style.getPropertyValue('--joaninha-up'),'0px');
});
test('physical vibration is optional, short, only during the eligible walk and cancelled on finish',()=>{
 const f=setup({vibration:true});f.place(98,200);f.sync();f.tick(4999);
 assert.equal(f.vibrationCalls.length,0);f.tick(1);
 assert.equal(f.vibrationCalls.length,1);
 const pattern=Array.from(f.vibrationCalls[0]),duration=parseInt(f.emoji(98).style.getPropertyValue('--joaninha-duration'));
 assert.equal(pattern[0],0);assert.equal(pattern[1],200);
 assert.ok(pattern.length>5);assert.ok(pattern.filter((_,i)=>i%2===0).every(n=>n>=0&&n<=12));
 assert.ok(pattern.reduce((a,b)=>a+b,0)<=duration);
 const e=f.emoji(98);e.emit('animationend',{target:e,animationName:'joaninhaWalk'});
 assert.equal(f.vibrationCalls[1],0);f.stop();assert.equal(f.vibrationCalls.length,2);
 const cancelled=setup({vibration:true});cancelled.place(98,200);cancelled.sync();cancelled.tick(5000);cancelled.stop();
 assert.equal(cancelled.vibrationCalls[1],0);
 const moved=setup({vibration:true});moved.place(98,200);moved.sync();moved.tick(5000);moved.move(50);
 assert.equal(moved.vibrationCalls[1],0);assert.equal(moved.vibrationCalls.length,2);
 for(const vibration of [null,false,'throw']){
  const unsupported=setup({vibration});unsupported.place(98,200);unsupported.sync();unsupported.tick(5000);
  assert.ok(unsupported.faded(98));unsupported.stop();assert.equal(unsupported.vibrationCalls.length,vibration===null?0:1);
 }
 const wrong=setup({vibration:true,item:'Gato 🐱'});wrong.place(98,200);wrong.sync();wrong.tick(10000);
 assert.equal(wrong.vibrationCalls.length,0);
});

test('IPA native pulses are driven by visual step events, not a separate timer',()=>{
 const f=setup({native:true,vibration:true});f.place(98,200);f.sync();
 f.emoji(98).bounds={top:200,bottom:221,left:130,right:151,width:21,height:21};
 f.tick(4999);assert.deepEqual(f.nativeCalls,[]);f.tick(1);
 assert.deepEqual(f.nativeCalls,['prepare']);assert.deepEqual(f.vibrationCalls,[]);
 const e=f.emoji(98),body=e.children[0];
 const step=()=>body.emit('animationiteration',{target:body,animationName:'joaninhaSteps'});
 f.tick(1000);assert.deepEqual(f.nativeCalls,['prepare']);
 step();step();step();assert.deepEqual(f.nativeCalls,['prepare','step','step']);
 body.emit('animationiteration',{target:body,animationName:'unrelated'});
 e.bounds={top:900,bottom:921,left:130,right:151,width:21,height:21};step();step();
 assert.deepEqual(f.nativeCalls,['prepare','step','step']);
 e.bounds={top:200,bottom:221,left:130,right:151,width:21,height:21};f.document.hidden=true;step();
 assert.deepEqual(f.nativeCalls,['prepare','step','step']);
 f.document.hidden=false;e.emit('animationend',{target:e,animationName:'joaninhaWalk'});
 assert.deepEqual(f.nativeCalls,['prepare','step','step','stop']);step();
 assert.deepEqual(f.nativeCalls,['prepare','step','step','stop']);
});
test('native step listeners are removed on cancellation and not registered for other animals',()=>{
 const f=setup({native:true});f.place(98,200);f.sync();f.tick(5000);const body=f.emoji(98).children[0];
 f.stop();assert.deepEqual(f.nativeCalls,['prepare','stop']);
 assert.equal(body.handlers.get('animationiteration').size,0);
 const other=setup({native:true,item:'Gato 🐱'});other.place(98,200);other.sync();other.tick(10000);
 assert.deepEqual(other.nativeCalls,[]);
});

test('direct native WKWebView handler wins even without the legacy bridge marker',async()=>{
 const f=setup({direct:true,vibration:true});f.place(98,200);f.sync();
 f.emoji(98).bounds={top:200,bottom:221,left:130,right:151,width:21,height:21};
 f.tick(5000);assert.deepEqual(f.nativeCalls,['prepare']);
 const e=f.emoji(98),body=e.children[0];
 body.emit('animationiteration',{target:body,animationName:'joaninhaSteps'});
 body.emit('animationiteration',{target:body,animationName:'joaninhaSteps'});
 body.emit('animationiteration',{target:body,animationName:'joaninhaSteps'});
 await Promise.resolve();
 const stats=f.context.hapticStats();assert.equal(stats.sent,2);assert.equal(stats.confirmed,2);assert.equal(stats.errors,0);assert.equal(stats.mode,'coreHaptics');
 assert.deepEqual(f.nativeCalls,['prepare','step','step']);assert.deepEqual(f.vibrationCalls,[]);
 e.emit('animationend',{target:e,animationName:'joaninhaWalk'});
 assert.deepEqual(f.nativeCalls,['prepare','step','step','stop']);
 assert.match(html,/id="joaninhaHapticTest" hidden/);
});
test('secret update tab sends an explicit native vibration test and reports the reply',async()=>{
 const f=setup({direct:true});
 const nodes={joaninhaHapticTest:new Element(),joaninhaHapticTestBtn:new Element(),joaninhaHapticStatus:new Element()};
 f.context.$=id=>nodes[id];f.context.showJoaninhaHapticTest();
 assert.equal(nodes.joaninhaHapticTest.hidden,false);assert.equal(f.nativeCalls.length,0);
 await f.context.testJoaninhaHaptic();
 assert.deepEqual(f.nativeCalls,['test']);assert.match(nodes.joaninhaHapticStatus.textContent,/Comando nativo confirmado.*motor háptico disponível/);
 assert.equal(nodes.joaninhaHapticTestBtn.disabled,false);
 assert.equal(f.timers.size,0);
 const web=setup();web.context.$=id=>nodes[id];web.context.showJoaninhaHapticTest();
 assert.equal(nodes.joaninhaHapticTest.hidden,true);
 await web.context.testJoaninhaHaptic();assert.match(nodes.joaninhaHapticStatus.textContent,/não possui o módulo/);
});
