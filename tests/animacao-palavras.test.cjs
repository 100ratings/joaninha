const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf(' const REPLY_FADE_MS='),html.indexOf(' // Move only the affected item slots'));
class El{
 constructor(tag=''){this.tag=tag;this.children=[];this.dataset={};this.style={};this.className='';this.value='';
 this.classList={add:(...ss)=>{this.className=[...new Set(this.className.split(/\s+/).filter(Boolean).concat(ss))].join(' ');},
  remove:(...ss)=>{this.className=this.className.split(/\s+/).filter(x=>x&&!ss.includes(x)).join(' ');},contains:s=>this.className.split(/\s+/).includes(s)};}
 set textContent(s){this.value=String(s);this.children=[];}
 get textContent(){return this.value+this.children.map(x=>x.textContent).join('');}
 appendChild(x){if(this.tops)x.top=this.tops[this.children.length]??0;this.children.push(x);}
 contains(x){return this.children.includes(x);}
 getBoundingClientRect(){return {top:this.top??0};}
 append(...args){this.children.push(...args);}
}
const list=new El('list');
const context=vm.createContext({document:{createElement:t=>new El(t),createTextNode:s=>({textContent:s})},list});
vm.runInContext(source+';this.appendReplyRow=appendReplyRow;this.replyRowTiming=replyRowTiming;this.revealReplyOpening=revealReplyOpening;',context);
test('number and words reveal at 40ms intervals without changing original text, spaces, or force index',()=>{
 const row=context.appendReplyRow('João  de Souza 🌿',5,6,list,true);
 const [number,word]=row.children;
 assert.equal(row.dataset.forceIndex,'6');
 assert.equal(number.textContent,'6.');
 assert.ok(number.className.includes('reply-stream-token'));
 assert.equal(word.textContent,'João  de Souza 🌿');
 assert.deepEqual(word.children.filter(x=>x.className==='reply-stream-token').map(x=>x.style.animationDelay),['40ms','80ms','120ms','160ms']);
 assert.deepEqual({...context.replyRowTiming('Michael Jackson')},{next:120,settled:330});
 assert.deepEqual({...context.replyRowTiming('Neymar')},{next:110,settled:290});
 // A grid swap writes textContent instantly and preserves the row, with no new token animation.
 word.textContent='Leonardo DiCaprio';
 assert.equal(word.children.length,0);assert.equal(word.textContent,'Leonardo DiCaprio');
});
test('history restore uses plain text and never animates old rows',()=>{
 const target=new El('history');
 const row=context.appendReplyRow('Taylor Swift',0,null,target);
 assert.equal(row.children[1].textContent,'Taylor Swift');
 assert.equal(row.children[1].children.length,0);
 assert.equal(row.children[0].className,'number');
 assert.deepEqual(row.dataset,{});
});
test('stream applies exactly 250ms ease-out opacity, only to freshly generated content',()=>{
 assert.match(html,/@keyframes reply-stream-in\{from\{opacity:0\}to\{opacity:1\}\}/);
 assert.match(html,/#app\.scene-list #list \.row\.reply-stream-row \.reply-stream-token,\s*#app\.scene-list #list \.words-opening-line\.revealing \.reply-stream-token\{\s*animation:reply-stream-in 250ms ease-out both;/);
});
function openingHarness(items,{tops=items.map((_,i)=>i*30),bottom=100,force=null}={}){
 const target=new El('list');target.tops=tops;
 const events=new Map(),timers=new Map(),finished=[];
 let id=0;
 const scroller={scrollTop:0,getBoundingClientRect:()=>({bottom}),
  addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:(name,fn)=>{assert.equal(events.get(name),fn);events.delete(name);}};
 const c=vm.createContext({document:{createElement:t=>new El(t),createTextNode:s=>({textContent:s})},list:target,
  setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},clearTimeout:key=>timers.delete(key)});
 vm.runInContext(source+';this.revealReplyOpening=revealReplyOpening;',c);
 const opening=c.revealReplyOpening({ordered:items,forcedPosition:force,scroller,target,onFinish:()=>finished.push('finish')});
 function tick(ms){assert.equal(timers.size,1);const [key,task]=timers.entries().next().value;assert.equal(task.ms,ms);timers.delete(key);task.fn();}
 const pending=()=>target.children.filter(row=>row.classList.contains('reply-stream-pending'));
 const animated=()=>target.children.filter(row=>row.classList.contains('reply-stream-row'));
 return {target,scroller,events,timers,finished,opening,tick,pending,animated};
}
test('whole list exists before the first reveal; only the viewport-sized opening plus two buffer rows is hidden',()=>{
 const items=Array.from({length:100},(_,i)=>'Nome '+(i+1));
 const r=openingHarness(items,{bottom:100,tops:items.map((_,i)=>i*30),force:73});
 assert.equal(r.target.children.length,100);
 assert.equal(r.pending().length,6); // four visible and two just below the viewport
 assert.equal(r.animated().length,0);
 assert.equal(r.target.children[99].textContent,'100.Nome 100');
 assert.equal(r.target.children[72].dataset.forceIndex,'73');
 r.tick(250);
 assert.equal(r.target.children.length,100);
 assert.equal(r.pending().length,5);
 assert.deepEqual(r.animated(),[r.target.children[0]]);
 assert.equal(r.target.children[99].children[1].children.length,0);
 assert.equal(r.finished.length,0);
});
test('wrapped row geometry determines the opening; a tall viewport is capped at 64 rows',()=>{
 const r=openingHarness(['a','b','c','d','e','f','g'],{tops:[0,20,80,160,180,200,220],bottom:100});
 assert.equal(r.pending().length,5);
 const items=Array(100).fill('a');
 assert.equal(openingHarness(items,{bottom:10000}).pending().length,64);
});
test('opening preserves the original per-token cadence and settles before ending',()=>{
 const r=openingHarness(['Neymar','Michael Jackson','João de Souza'],{bottom:1000,force:2});
 assert.equal(r.target.children.length,3);
 r.tick(250);assert.equal(r.animated().length,1);
 r.tick(110);assert.equal(r.animated().length,2);
 r.tick(120);assert.equal(r.animated().length,3);
 assert.equal(r.pending().length,0);
 assert.deepEqual(r.finished,[]);
 r.tick(380);
 assert.deepEqual(r.finished,['finish']);
 assert.equal(r.animated().length,0);
 assert.equal(r.timers.size,0);assert.equal(r.events.size,0);
 assert.equal(r.target.children[1].dataset.forceIndex,'2');
});
test('scrolling or a swipe reveals the whole list immediately without rebuilding DOM or rewriting scroll',()=>{
 for(const gesture of ['scroll','touch','wheel']){
  const r=openingHarness(Array.from({length:100},(_,i)=>'Item '+i));
  r.tick(250);
  const rows=r.target.children.slice(),firstChild=rows[0].children[1].children[0];
  r.scroller.scrollTop=360;
  if(gesture==='scroll')r.events.get('scroll')();
  if(gesture==='touch'){r.events.get('touchstart')({touches:[{clientY:100}]});r.events.get('touchmove')({touches:[{clientY:80}]});}
  if(gesture==='wheel')r.events.get('wheel')({deltaY:1});
  assert.deepEqual(r.finished,['finish']);
  assert.equal(r.pending().length,0);assert.equal(r.animated().length,0);
  assert.equal(r.target.children.length,100);
  assert.ok(rows.every((row,i)=>row===r.target.children[i]));
  assert.equal(rows[0].children[1].children[0],firstChild);
  assert.equal(r.scroller.scrollTop,360);
  assert.equal(r.timers.size,0);assert.equal(r.events.size,0);
 }
});
test('a pending row animates its current text after a forced slot changes; disposing reveals everything without firing finish',()=>{
 const r=openingHarness(['A','B','C','D'],{bottom:1000});
 r.target.children[1].children[1].textContent='Michael Jackson';
 r.tick(250);r.tick(110);
 assert.equal(r.target.children[1].children[1].textContent,'Michael Jackson');
 assert.deepEqual(r.target.children[1].children[1].children.filter(x=>x.className==='reply-stream-token').map(x=>x.style.animationDelay),['40ms','80ms']);
 r.opening.dispose();r.opening.dispose();
 assert.deepEqual(r.finished,[]);assert.equal(r.pending().length,0);assert.equal(r.animated().length,0);
 assert.equal(r.timers.size,0);assert.equal(r.events.size,0);
});
test('empty result never leaves an opening timer or busy state behind',()=>{
 const r=openingHarness([]);
 r.tick(250);
 assert.deepEqual(r.finished,['finish']);assert.equal(r.events.size,0);assert.equal(r.timers.size,0);
});
test('ordinary generator uses opening-only reveal, while 10k word-list logic stays separate',()=>{
 assert.match(html,/openingReplyList=revealReplyOpening\(\{ordered,forcedPosition:position,scroller,target:list,onFinish:\(\)=>\{/);
 assert.match(html,/function cancelReply\(\)\{\s*replyToken\+\+;\s*disposeReplyOpening\(\);\s*disposeWordList\(\)/);
 assert.doesNotMatch(html,/if\(openingWordList\|\|openingReplyList\)\{jump/);
 assert.match(html,/#app\.scene-list #list \.row\.reply-stream-pending\{visibility:hidden\}/);
 assert.match(html,/#app\.scene-list #list \.row\.reply-stream-row\{\s*animation:motion2Fade \.38s/);
 assert.match(html,/openingWordList=JoaninhaWords\.reveal/);
});
