const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf(' const REPLY_FADE_MS='),html.indexOf(' // Move only the affected item slots'));
class El{
 constructor(tag=''){this.tag=tag;this.children=[];this.dataset={};this.style={};this.className='';this.value='';
 this.classList={add:s=>{this.className+=' '+s;}};}
 set textContent(s){this.value=String(s);this.children=[];}
 get textContent(){return this.value+this.children.map(x=>x.textContent).join('');}
 appendChild(x){this.children.push(x);}
 append(...args){this.children.push(...args);}
}
const list=new El('list');
const context=vm.createContext({document:{createElement:t=>new El(t),createTextNode:s=>({textContent:s})},list});
vm.runInContext(source+';this.appendReplyRow=appendReplyRow;this.replyRowTiming=replyRowTiming;',context);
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
 assert.match(html,/#app\.scene-list #list \.row \.reply-stream-token,\s*#app\.scene-list #list \.words-opening-line\.revealing \.reply-stream-token\{\s*animation:reply-stream-in 250ms ease-out both;/);
});
test('ordinary generator emits exactly one row per callback and settles before ending',()=>{
 const body=html.slice(html.indexOf('   let count=0;\n   const finish='),html.indexOf('  }catch(error){\n   await thinkingFinished;',html.indexOf('   let count=0;\n   const finish=')));
 const callbacks=[],emitted=[],ended=[];
 const c=vm.createContext({
  token:1,replyToken:1,ordered:['Neymar','Michael Jackson','João de Souza'],activeGridList:{token:1,gridApplied:true,forcePosition:2},forcedPosition:null,list,
  replyRowTiming:context.replyRowTiming,
  appendReplyRow:(item,i,p,target,animate)=>emitted.push({item,i,p,animate}),
  refreshJump(){},updateComposer(){},rememberCompletedConversation:()=>ended.push('saved'),showScene:scene=>ended.push(scene),
  generating:true,timer:null,setTimeout:(fn,ms)=>{callbacks.push({fn,ms});return callbacks.length;}
 });
 vm.runInContext(body,c);
 const next=ms=>{assert.equal(callbacks.length,1);const task=callbacks.shift();assert.equal(task.ms,ms);task.fn();};
 next(250);assert.equal(emitted.length,1);
 next(110);assert.equal(emitted.length,2);
 next(120);assert.equal(emitted.length,3);
 assert.ok(emitted.every(x=>x.p===2&&x.animate));
 assert.deepEqual(ended,[]);
 next(370);assert.deepEqual(ended,['end','saved']);assert.equal(c.generating,false);
 // A superseded callback cannot append or complete a prior list.
 vm.runInContext(body.replace('let count=0;','let count=0;'),vm.createContext({...c,replyToken:2,setTimeout:(fn,ms)=>callbacks.push({fn,ms})}));
 next(250);assert.equal(emitted.length,3);assert.deepEqual(ended,['end','saved']);
});
