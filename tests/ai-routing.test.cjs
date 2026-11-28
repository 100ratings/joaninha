'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const aiSource=html.slice(html.indexOf(' const AI_ENDPOINT='),html.indexOf(' // Source-of-truth category and list logic'));
const replySource=html.slice(html.indexOf(' async function startReply('),html.indexOf(' function refreshJump()'));
class Element{
 constructor(){this.dataset={};this.children=[];this.value='';this.hidden=false;this._text='';this.attrs={};this.style={animationDelay:'',removeProperty:k=>{if(k==='animation-delay')this.style.animationDelay=''}};const classes=new Set();this.classList={add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c),toggle:(c,on)=>on?classes.add(c):classes.delete(c)};}
 get textContent(){return this._text+this.children.map(n=>n.textContent).join('')}
 set textContent(value){this._text=String(value);this.children=[]}
 appendChild(node){this.children.push(node);return node}
 removeChild(node){const i=this.children.indexOf(node);assert.ok(i>=0);this.children.splice(i,1);return node}
 replaceChildren(...nodes){this._text='';this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 addEventListener(k,callback){(this.handlers??={})[k]=callback}
 querySelector(key){return (this.selectors??={})[key]??=new Element()}
}
function harness(){
 const el=new Map(),$=id=>{if(!el.has(id))el.set(id,new Element());return el.get(id)};
 const calls=[],storage=new Map(),historyHost=new Element(),scroller=new Element(),list=$('list'),app=new Element();
 let configured=false;
 const c=vm.createContext({$,scroller,list,app,historyHost,activeTurn:new Element(),
  localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  navigator:{onLine:true},document:{hidden:false,createElement:()=>new Element(),createTextNode:t=>({textContent:t})},
  AbortController,fetch:async(url,opts)=>{
   const route=new URL(url).pathname,body=JSON.parse(opts.body);
   calls.push({route,body});
   let result={ok:true,configured};
   if(route==='/key'){configured=true;result.configured=true}
   if(route==='/respond')result={ok:true,text:body.mode==='shitbot'?'Alex, duas vezes ao dia, verde-musgo e consistência média':'Resposta geral'};
   return {ok:true,json:async()=>result};
  },setTimeout:(fn,delay)=>delay>10000?null:setTimeout(fn,0),clearTimeout,
  REPLY_TOKEN_GAP_MS:40,REPLY_FADE_MS:250,
  scene:'home',keyboard:false,drawer:false,peekPanelOpen:false,activeSettingsTab:'api',
  generating:false,timer:null,replyToken:0,gridDigits:'',activeGridList:null,
  draft:'',caretPos:0,capsLocked:false,shiftNext:true,numberGridEnabled:false,numberGridVisible:false,
  openingReplyList:null,openingWordList:null,pendingManualInject:null,
  stopAuto(){},closeAnswerOptions(){},disposeReplyOpening(){},disposeWordList(){},resetAnswerInteractions(){},
  setSecretMode(){},setDoubleForceEnabled(){},refreshLetterLabels(){},updateComposer(){},
  refreshJump(){},rememberCompletedConversation(){},settleFollowupScroll(){},
  showScene(next){c.scene=next;},archiveCurrentTurn(){
   if(c.scene!=='end')return;
   const section=new Element(),intro=section.querySelector('.archived-intro');
   intro.textContent=$('answerIntro').textContent;intro.dataset={...$('answerIntro').dataset};
   section.querySelector('.archived-bubble-row .bubble').textContent=$('bubble-row').querySelector('.bubble').textContent;
   historyHost.appendChild(section);
  },
  parseRequest(msg){return msg.startsWith('Liste')?{candidates:[{file:'celebridades'}],quantity:100}:null},
  resolveList:async request=>{if(!request||c.failLocal)throw Error('pedido invalido');return {file:'celebridades',quantity:100,items:Array.from({length:100},(_,i)=>'Item '+i),manualInjectVersion:null}},
  shuffleNormalList:items=>({ordered:items,reservedPosition:1}),
  arrange:items=>items,rememberReservedPosition(){},introForRequest:()=> 'Lista local:',
  revealReplyOpening:({ordered,target,onFinish})=>{for(const item of ordered){const node=new Element();node.textContent=item;target.appendChild(node)};setTimeout(onFinish,0);return {dispose(){}}},
  diag:{event(){}},console
 });
 vm.runInContext(aiSource+replySource+';this.start=startReply;this.configure=configureApi;this.reveal=revealShitbot;this.renderText=renderAIText;this.animateText=animateAIText;this.disposeText=disposeAITextOpening;this.getOpening=()=>openingAIText;this.hasPendingMarker=hasPendingShitbotMarker;this.getMode=()=>({armed:shitbotArmed,pending:!!shitbotPending,fallback:apiFallback});',c);
 const wait=()=>new Promise(r=>setTimeout(r,15));
 return {c,$,calls,storage,scroller,send:async(...args)=>{await c.start(...args);await wait();return $('answerIntro').textContent},wait};
}
test('local routing, configurable fallback, contextual AI, controlled ShitBot and no API on swipe',async()=>{
 const h=harness();
 assert.match(await h.send('Qual a capital?'),/Desculpe/);
 assert.equal(h.calls.length,0);
 h.$('apiAccessCode').value='a'.repeat(43);h.$('apiKeyInput').value='sk-proj-'+'T'.repeat(40);
 await h.c.configure(true);
 assert.equal(h.$('apiKeyInput').value,'');
 assert.ok(!JSON.stringify([...h.storage]).includes('sk-proj-'));
 h.$('apiFallbackToggle').handlers.click();
 assert.equal(h.c.getMode().fallback,true);
 assert.equal(await h.send('Qual a capital?'),'Resposta geral');
 assert.equal(await h.send('E por quê?'),'Resposta geral');
 assert.equal(h.calls.at(-1).body.context.length,2);
 const before=h.calls.length;
 assert.equal(await h.send('Liste 100 celebridades'),'Lista local:');
 assert.equal(h.$('list').children.length,100);
 assert.equal(h.calls.length,before);
 h.c.failLocal=true;
 assert.match(await h.send('Liste 100 celebridades'),/Desculpe/);
 assert.equal(h.calls.length,before);
 h.c.failLocal=false;
 assert.match(await h.send('pergunta secreta',19),/Desculpe/);
 assert.equal(h.calls.length,before);
 h.$('apiFallbackToggle').handlers.click();
 assert.equal(h.c.getMode().fallback,false);
 assert.match(await h.send('pergunta geral'),/Desculpe/);
 assert.equal(h.calls.length,before);
 assert.match(await h.send('Ative o modo ShitBot 8000'),/Modo ShitBot8000 ativado/);
 assert.equal(h.calls.length,before);
 const first=await h.send('Como Alex, que faz cocô duas vezes por dia verde musgo, misturaria as cartas?');
 assert.match(first,/Alex/);assert.match(first,/19 cartas/);assert.match(first,/9 seriam pretas/);assert.match(first,/5 pertencem/);assert.match(first,/\n\nPensando$/);
 assert.ok(h.$('answerIntro').children.some(node=>node.classList?.contains('shitbot-thinking')));
 assert.ok(!first.includes('dama de copas'));
 assert.equal(h.calls.length,before+1);
 assert.equal(h.calls.at(-1).body.mode,'shitbot');assert.deepEqual(h.calls.at(-1).body.context,[]);
 // A real upward touch, never while the keyboard or settings are visible.
 h.c.keyboard=true;assert.equal(h.c.reveal(),false);h.c.keyboard=false;
 const originalNodes=h.$('answerIntro').children.slice(0,-1);
 h.scroller.handlers.touchstart({touches:[{clientX:100,clientY:350}]});
 h.scroller.handlers.touchend({changedTouches:[{clientX:100,clientY:150}]});
 const full=h.$('answerIntro').textContent;
 assert.ok(full.startsWith(first.replace(/Pensando$/,'')));assert.match(full,/dama de copas/);
 assert.ok(!full.includes('Pensando'));
 assert.ok(!h.$('answerIntro').children.some(node=>node.classList?.contains('shitbot-thinking')));
 originalNodes.forEach((node,i)=>assert.equal(h.$('answerIntro').children[i],node));
 assert.match(full,/intestinais\. 🤖\n\n🤖 Peço/);
 assert.equal(h.calls.length,before+1);assert.equal(h.c.reveal(),false);
 await h.wait();assert.equal(h.c.scene,'end');
 assert.match(await h.send('pergunta geral'),/Desculpe/);assert.equal(h.calls.length,before+1);
});

test('AI only: every word animates through completion while geometry and content are reserved',async()=>{
 const h=harness(),intro=h.$('answerIntro');
 const text=Array.from({length:300},(_,i)=>'palavra'+i).join(' ')+'\n\nPensando';
 const tokens=h.c.renderText(intro,text,'shitbot',true);
 assert.equal(intro.textContent,text);
 assert.equal(tokens.length,301);
 h.c.animateText(h.c.replyToken,tokens);
 assert.equal(h.c.scene,'list');
 assert.equal(h.c.generating,true);
 assert.equal(tokens[0].style.animationDelay,'250ms');
 assert.equal(tokens[300].style.animationDelay,'12250ms');
 assert.ok(tokens[300].classList.contains('shitbot-thinking'));
 assert.ok(tokens.every(token=>token.classList.contains('streaming')));
 assert.equal(intro.textContent,text);
 // No viewport cutoff or scrolling handlers for AI: all 301 words are animated.
 assert.match(html,/#answerIntro\.ai-text \.ai-stream-token\.streaming\{\s*animation:reply-stream-in 250ms ease-out both;/);
 assert.match(html,/#app\.scene-list #answerIntro\.ai-text\{animation:none\}/);
 h.c.disposeText();
 assert.ok(tokens.every(token=>!token.classList.contains('streaming')&&!token.style.animationDelay));
 assert.equal(intro.textContent,text);
 // Saved/history text is restored without animation.
 const restored=h.c.renderText(intro,text,'shitbot');
 assert.equal(restored.length,0);
 assert.equal(intro.textContent,text);
 assert.equal(h.c.getOpening(),null);
});

test('ShitBot pause shares the existing thinking appearance and restores older conversations',()=>{
 const h=harness(),intro=h.$('answerIntro');
 assert.match(html,/#thinking,\.shitbot-thinking\{[^}]*color:#a3a3a7;[^}]*font-size:var\(--thinking-font,17px\);[^}]*line-height:1\.4117647059;[^}]*font-weight:400/);
 assert.match(html,/html\[data-theme="light"\] #thinking,html\[data-theme="light"\] \.shitbot-thinking\{color:#717175\}/);
 assert.match(html,/#answerIntro\.ai-text \.shitbot-thinking\.streaming\{\s*animation:motion2Fade \.45s/);
 const legacy='Primeira resposta\n\n[ainda analisando...]';
 const modern='Primeira resposta\n\nPensando';
 for(const text of [legacy,modern]){
  assert.equal(h.c.hasPendingMarker(text),true);
  assert.equal(h.c.renderText(intro,text,'shitbot').length,0);
  assert.equal(intro.textContent,modern);
  assert.equal(intro.children.filter(node=>node.classList?.contains('shitbot-thinking')).length,1);
  const completed=text+'\n\nResposta final';
  assert.equal(h.c.hasPendingMarker(completed),false);
  h.c.renderText(intro,completed,'shitbot');
  assert.equal(intro.textContent,'Primeira resposta\n\nResposta final');
  assert.ok(!intro.children.some(node=>node.classList?.contains('shitbot-thinking')));
 }
 h.c.renderText(intro,modern,'general');
 assert.ok(!intro.children.some(node=>node.classList?.contains('shitbot-thinking')));
 assert.equal(h.c.hasPendingMarker('Estou Pensando'),false);
 assert.match(html,/hasPendingShitbotMarker\(latestTurn\.intro\)/);
});

test('both thinking indicators track the existing font scale without changing question or answer sizes',()=>{
 const source=html.slice(html.indexOf(' const FONT_DEFAULT='),html.indexOf(' const cleanFontScale='));
 const apply=html.slice(html.indexOf(' function proportionalFonts('),html.indexOf(' function refreshFontControls('));
 const props={};
 const c=vm.createContext({fontScale:100,app:{style:{setProperty:(key,val)=>{props[key]=val}}}});
 vm.runInContext(source+apply+';this.apply=applyFonts;',c);
 for(const scale of [75,100,109,115,150]){
  c.fontScale=scale;c.apply();
  assert.equal(parseFloat(props['--thinking-font']),17*scale/100);
  assert.equal(parseFloat(props['--question-font']),Math.round(16.5*scale/10)/10);
  assert.equal(parseFloat(props['--answer-font']),Math.round(17.2*scale/10)/10);
 }
});
