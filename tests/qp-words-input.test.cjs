'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const W=require('../joaninha-palavras.js');
const take=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const nativeCode=take(' let lastNativeEdit=null;'," nativeInput.addEventListener('focus'");
const peekCode=take(' function currentSecretPeekCode(){',' // Identical five-second Peek');
function fixture(){
 const handlers={},attrs={},peek=[],sends=[],saved=[];
 const nativeInput={value:'',selectionStart:0,selectionEnd:0,spellcheck:true,
  setAttribute:(k,v)=>attrs[k]=v,addEventListener:(type,fn)=>handlers[type]=fn};
 const ctx=vm.createContext({nativeInput,secretMode:false,numberGridVisible:false,temporaryChat:false,
  generating:false,scene:'home',draft:'',caretPos:0,qpWordInput:null,keyboard:true,
  secretDigits:[],secondSecretDigits:[],doubleForceEnabled:false,quickPeekPointer:null,lastSecretPeekCode:null,
  lastSecretPosition:null,secretPeekTimer:null,secretPeek:{textContent:'',classList:{toggle(){},add(){},remove(){}}},
  SECRET_KEY_VALUES:{i:1,o:2,p:3,j:4,k:5,l:6,b:7,n:8,m:9},
  rememberLastSecretPeek:code=>saved.push(code),clearSecretPeek:()=>peek.push(null),
  diag:{event(){}},setTimeout:()=>1,clearTimeout(){},setKeyboard:v=>{ctx.keyboard=v},
  startReply:(...args)=>sends.push(args),forcedSecretPosition:()=>12,forcedSecondPosition:()=>null,
  updateComposer:()=>{nativeInput.value=ctx.draft;nativeInput.selectionStart=nativeInput.selectionEnd=ctx.caretPos;}
 });
 vm.runInContext(take(' function secretDigit(key){',' function secondSecretDigit')+
  take(' const QP_PROMPT=',' // Keep the iPhone\'s autocorrection')+
  nativeCode+peekCode+take(' function sendDraft(){',' // Appearance settings')+
  take(' function quickPeekValue(){',' function stopQuickPeek(){'),ctx);
 function input(data,type='insertText',selection=null){
  if(selection){[nativeInput.selectionStart,nativeInput.selectionEnd]=selection;}
  const {selectionStart:a,selectionEnd:b}=nativeInput;
  let prevented=false;
  const e={inputType:type,data,cancelable:true,preventDefault(){prevented=true;}};
  handlers.beforeinput(e);
  if(prevented)return;
  const value=nativeInput.value;
  if(type.startsWith('delete')){
   const start=a===b?Math.max(0,a-1):a;
   nativeInput.value=value.slice(0,start)+value.slice(b);
   nativeInput.selectionStart=nativeInput.selectionEnd=start;
  }else{
   nativeInput.value=value.slice(0,a)+data+value.slice(b);
   nativeInput.selectionStart=nativeInput.selectionEnd=a+data.length;
  }
  handlers.input(e);
 }
 const type=s=>Array.from(s).forEach(ch=>input(ch));
 const back=()=>input(null,'deleteContentBackward');
 const state=()=>ctx.qpWordInput;
 return {ctx,type,input,back,state,attrs,peek,sends,saved,nativeInput};
}
const prompt='Liste dez mil palavras aleatórias';
test('q is ordinary, only deliberate qp at start activates; alternate case works',()=>{
 const p=fixture();p.type('q');assert.equal(p.ctx.draft,'q');assert.equal(p.state(),null);
 p.type('uero');assert.equal(p.ctx.draft,'quero');assert.equal(p.state(),null);
 const a=fixture();a.type('Qp');assert.equal(a.ctx.draft,'Li');assert.ok(a.state());
 assert.equal(a.attrs.autocorrect,'off');assert.equal(a.nativeInput.spellcheck,false);
 const paste=fixture();paste.input('qp','insertFromPaste');assert.equal(paste.ctx.draft,'qp');assert.equal(paste.state(),null);
 const correction=fixture();correction.type('q');correction.input('p','insertReplacementText');assert.equal(correction.state(),null);
 const mid=fixture();mid.type('abcqp');assert.equal(mid.state(),null);
 for(const mode of ['numberGridVisible','temporaryChat','generating']){
  const blocked=fixture();blocked.ctx[mode]=true;blocked.type('qp');assert.equal(blocked.ctx.draft,'qp');assert.equal(blocked.state(),null);
 }
});
test('all six position keys show the same Lis, Peek shows the chosen single number',()=>{
 for(const [i,key] of [...'iopjkl'].entries()){
  const p=fixture();p.type('qp'+key);assert.equal(p.ctx.draft,'Lis');
  assert.equal(p.state().position,i+1);assert.equal(p.ctx.quickPeekValue(),String(i+1));
  assert.equal(p.ctx.secretPeek.textContent,String(i+1));assert.equal(p.saved.at(-1),String(i+1));
 }
 const p=fixture();p.type('qpbnmqa');assert.equal(p.ctx.draft,'Li');assert.equal(p.state().position,null);
});
test('GARRAFA input is fully masked, second qp closes word, arbitrary typing fills exact prompt and send passes separate word',()=>{
 const p=fixture();p.type('qppgarrafa');
 assert.equal(p.ctx.draft,prompt.slice(0,10));assert.equal(p.state().word,'garrafa');assert.equal(p.state().finished,false);
 p.ctx.sendDraft();assert.equal(p.sends.length,0);
 p.type('q');assert.equal(p.state().word,'garrafa');assert.equal(p.state().finished,false);
 p.type('p');assert.equal(p.state().finished,true);assert.equal(p.state().word,'garrafa');
 p.ctx.sendDraft();assert.equal(p.sends.length,0);
 p.type('abcdefghijklmnopqrstuvwxyz');assert.equal(p.ctx.draft,prompt);assert.equal(p.nativeInput.value,prompt);
 assert.equal(p.state().word,'garrafa');p.ctx.sendDraft();
 assert.deepEqual(p.sends[0],[prompt,3,null,null,'garrafa']);
});
test('literal q in que remains, mixed case terminates, accents and compound words preserved',()=>{
 const p=fixture();p.type('qpiqueijo São JoãoQP');
 assert.equal(p.state().position,1);assert.equal(p.state().word,'queijo São João');
 assert.equal(p.state().finished,true);
 const a=fixture();a.type('qpk');a.input('a\u0301');a.type('guaqp');
 assert.equal(a.state().word,'água');assert.equal(a.state().position,5);
});
test('backspace restores each accepted keystroke including terminator and position; cancel restores keyboard',()=>{
 const p=fixture();p.type('qppgarrafx');p.back();p.type('a');assert.equal(p.state().word,'garrafa');
 p.type('qp');p.back();assert.equal(p.state().finished,false);assert.ok(p.state().pendingQ);
 p.back();assert.equal(p.state().pendingQ,false);assert.equal(p.state().word,'garrafa');
 while(p.state().history.length>1)p.back();
 p.back();assert.equal(p.ctx.draft,'Li');assert.equal(p.state().position,null);
 p.back();assert.equal(p.ctx.draft,'q');assert.equal(p.state(),null);assert.equal(p.attrs.autocorrect,'on');
 p.back();assert.equal(p.ctx.draft,'');
});
test('paste and native autocorrection do not modify active secret input',()=>{
 const p=fixture();p.type('qpoabc');
 const before=p.ctx.draft;
 for(const type of ['insertReplacementText','insertFromPaste','insertFromSuggestion']){
  p.input('qpxyz',type);assert.equal(p.ctx.draft,before);assert.equal(p.state().word,'abc');
 }
});
test('full selection deletion cancels the mode and restores normal input',()=>{
 const p=fixture();p.type('qppgarrafa');p.input(null,'deleteContentBackward',[0,p.ctx.draft.length]);
 assert.equal(p.state(),null);assert.equal(p.ctx.draft,'');assert.equal(p.attrs.autocorrect,'on');
 p.type('quero');assert.equal(p.ctx.draft,'quero');
});
test('typed input passes real word to existing 10k engine, avoids Inject and preserves pending Work input',async()=>{
 const corpus=W.cleanWords(fs.readFileSync(path.join(__dirname,'../joaninha-palavras-ptbr.txt'),'utf8'));
 let injectCalls=0;
 const ctx=vm.createContext({pendingManualInject:{text:'Helena',version:42},loadWordCorpus:async()=>corpus,
  JoaninhaWords:W,replaceInjectMarkers:async()=>{injectCalls++;return ['Helena'];}});
 vm.runInContext(take(' async function resolveWordList(',' function disposeReplyOpening'),ctx);
 const result=await ctx.resolveWordList({quantity:10000},3,null,'garrafa');
 assert.equal(result.manualVersion,null);assert.equal(injectCalls,0);assert.equal(ctx.pendingManualInject.version,42);
 assert.equal(result.prepared.phases.length,7);
 for(const [i,phase] of result.prepared.phases.entries()){
  const rows=phase.split('\n');assert.equal(rows.length,10000);
  assert.ok(rows.every(w=>w.slice(3).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()[2]==='garrafa'[i]));
 }
 const legacy=await ctx.resolveWordList({quantity:10000},3,null);
 assert.equal(legacy.manualVersion,42);assert.equal(injectCalls,1);
});
test('source preserves independent legacy gestures, mask and send guards, and reset boundary',()=>{
 assert.match(html,/const QP_PROMPT='Liste dez mil palavras aleatórias'/);
 assert.match(html,/numberGridVisible\|\|qpWordInput\?'Perguntar ao ChatGPT \.'/);
 assert.match(html,/if\(qpWordInput&&!qpWordReady\(qpWordInput\)\)return;/);
 assert.match(html,/if\(qpWordInput\)\{clearQpWordInput\(\);draft='';caretPos=0;\}/);
 assert.match(html,/pendingManualInject=\{text,version:\+\+manualInjectSequence\}/);
});

test('QP only displays the position in Peek, never the captured word',()=>{
 const p=fixture();p.type('qpp');
 assert.equal(p.ctx.secretPeek.textContent,'3');assert.equal(p.ctx.quickPeekValue(),'3');
 for(const key of 'garrafaqpabcdefghijk'){
  p.type(key);
  assert.equal(p.ctx.quickPeekValue(),'3');
  assert.equal(p.ctx.secretPeek.textContent,'3');
  assert.doesNotMatch(p.nativeInput.value,/garrafa/i);
 }
 assert.equal(p.state().word,'garrafa');
});
