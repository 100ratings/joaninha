'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf(' let joaninhaFade=null;'),html.indexOf(' function setWordListIndicator('));
class Element {
 constructor(top=0,bottom=800){
  this.bounds={top,bottom,height:bottom-top};
  this.children=[];this.dataset={};this.textContent='';this.handlers=new Map();
  const classes=new Set();
  this.classList={add:(...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),contains:n=>classes.has(n)};
 }
 getBoundingClientRect(){return this.bounds;}
 addEventListener(type,fn){if(!this.handlers.has(type))this.handlers.set(type,new Set());this.handlers.get(type).add(fn);}
 removeEventListener(type,fn){this.handlers.get(type)?.delete(fn);}
 emit(type){for(const fn of [...(this.handlers.get(type)||[])])fn();}
 querySelector(selector){return selector==='.word'?this.children[1]:null;}
}
function setup({position=98,category='animais',forced=true,item='Joaninha 🐞',marker=true,allowed=true,scene='end'}={}){
 let now=0,seq=0;const timers=new Map(),frames=new Map();
 const window=new Element(),document=new Element();
 document.hidden=false;document.body=new Element();
 window.visualViewport=new Element();window.visualViewport.offsetTop=0;window.visualViewport.height=800;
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
 vm.runInContext(source+'\nthis.controller=()=>joaninhaFade;',context);
 const tick=ms=>{const end=now+ms;while(timers.size){const [id,t]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(t.at>end)break;now=t.at;timers.delete(id);t.fn();}now=end;};
 const flush=()=>{for(const [id,fn] of [...frames]){frames.delete(id);fn(now);}};
 const place=(i,top,bottom=top+21)=>{target.children[i-1].bounds={top,bottom,height:bottom-top};};
 const scroll=()=>{scroller.emit('scroll');flush();};
 const word=i=>target.children[i-1].children[1];
 const faded=i=>word(i).classList.contains('joaninha-fading')||word(i).classList.contains('joaninha-vanished');
 const sync=()=>{context.syncJoaninhaFade();flush();};
 const move=next=>{
  const old=active.forcePosition,other=active.ordered[next-1];
  active.ordered[old-1]=other;active.ordered[next-1]=active.items[0];
  word(old).textContent=other;word(next).textContent=active.items[0];
  delete target.children[old-1].dataset.forceIndex;target.children[next-1].dataset.forceIndex=String(next);
  active.forcePosition=next;active.gridApplied=true;sync();
 };
 return {active,target,context,scroller,window,document,timers,frames,tick,place,scroll,word,faded,sync,move,
  stop:()=>context.stopJoaninhaFade(), controller:()=>context.controller()};
}
test('only actual primary ladybug force in original animais catalog is eligible',()=>{
 for(const options of [{category:'animaisaleatorios'},{category:'palavrasaleatorias'},{category:'musicas'},
  {forced:false},{item:'Gato 🐱'},{item:'Veado 🦌'},{item:'Joaninha grande'},{marker:false},{scene:'list'}]){
  const f=setup(options);f.place(98,200);f.sync();f.scroll();f.tick(20000);
  assert.equal(f.controller(),null,JSON.stringify(options));assert.equal(f.timers.size,0);assert.equal(f.frames.size,0);
  assert.equal(f.faded(98),false);
 }
 const f=setup();f.active.ordered[97]='Gato 🐱';f.place(98,200);f.sync();assert.equal(f.controller(),null);
});
test('first fully visible frame starts exactly one five-second timer, never resets when scrolling away',()=>{
 const f=setup();f.sync();f.tick(20000);assert.equal(f.timers.size,0);
 f.place(98,75,96);f.scroll();assert.equal(f.timers.size,0); // covered by header
 f.place(98,690,711);f.scroll();assert.equal(f.timers.size,0); // covered by composer
 f.place(98,200);f.scroll();assert.equal(f.timers.size,1);
 f.tick(2000);f.place(98,1000);f.scroll();f.tick(2000);f.place(98,400);f.scroll();
 f.tick(999);assert.equal(f.faded(98),false);f.tick(1);assert.equal(f.faded(98),true);
 assert.ok(f.word(98).classList.contains('joaninha-fading'));
 assert.equal(f.target.children[97].children[0].textContent,'98.');
 assert.equal(f.word(98).textContent,'Joaninha 🐞');
 assert.equal(f.target.children.length,100);
 for(let i=1;i<=100;i++)if(i!==98)assert.equal(f.faded(i),false);
 f.place(98,1000);f.scroll();f.tick(10000);f.place(98,200);f.scroll();
 assert.equal(f.faded(98),true);assert.equal(f.timers.size,0);assert.equal(f.frames.size,0);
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
 f.place(98,200);f.move(98);f.tick(2000);f.move(80);f.tick(2999);
 assert.equal(f.faded(80),false);assert.equal(f.faded(98),false);
 f.tick(1);assert.equal(f.faded(80),true);assert.equal(f.faded(98),false);
 f.move(45);assert.equal(f.faded(80),false);assert.equal(f.faded(45),true);
 assert.ok(f.word(45).classList.contains('joaninha-vanished'));
 assert.equal(f.timers.size,0);
});
test('only the word and emoji fade, numbering/geometry/10k indicator unchanged',()=>{
 assert.match(html,/#list \.word\.joaninha-fading\{opacity:0;transition: opacity 2s ease-in-out;\}/);
 assert.match(html,/#more circle:first-child\{opacity:1;transition:none\}/);
 assert.doesNotMatch(source,/scrollTop\s*=|\.textContent\s*=(?!=)|\.replaceChildren\(/);
 assert.match(html,/function cancelReply\(\)\{[\s\S]{0,150}stopJoaninhaFade\(\)/);
 assert.match(html,/function startReply\([^)]*\)\{\s*const token=\+\+replyToken;\s*stopJoaninhaFade\(\)/);
 assert.match(html,/openingReplyList=null;\s*if\(token!==replyToken\)return;\s*timer=null;showScene\('end'\);[^\n]+\n\s*syncJoaninhaFade\(\)/);
});
