'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
test('only the first dot can disappear, instantly, without a geometry change',()=>{
 assert.match(html,/#more circle:first-child\{opacity:1;transition:none\}/);
 assert.match(html,/#more\[data-word-list-state="force"\] circle:first-child\{opacity:0\}/);
 assert.doesNotMatch(html,/#more\[data-word-list-state="final"\]/);
 const marker=html.match(/<button id="more"[^>]*>([\s\S]*?)<\/button>/)[1];
 assert.equal((marker.match(/<circle /g)||[]).length,3);
 assert.match(marker,/<circle cx="4" cy="12" r="1\.8"\/><circle cx="12" cy="12" r="1\.8"\/><circle cx="20" cy="12" r="1\.8"\/>/);
});
function fakeIndicator(){
 let writes=0;const raw={};
 const dataset=new Proxy(raw,{set(t,k,v){writes++;t[k]=v;return true},deleteProperty(t,k){if(k in t)writes++;delete t[k];return true}});
 const c=vm.createContext({$:()=>({dataset})});
 const code=html.slice(html.indexOf(' function setWordListIndicator('),html.indexOf(' function disposeWordList('));
 vm.runInContext(code,c);
 return{set:c.setWordListIndicator,raw,get writes(){return writes;}};
}
test('three dots until armed; two dots during readiness, including final readiness; three during motion and completion',()=>{
 const f=fakeIndicator(),set=f.set;
 set('preview');assert.equal(f.raw.wordListState,undefined);assert.equal(f.writes,0);
 set('armed');assert.equal(f.raw.wordListState,'force');assert.equal(f.writes,1);
 set('armed');assert.equal(f.writes,1);
 set('running');assert.equal(f.raw.wordListState,undefined);assert.equal(f.writes,2);
 set('running');assert.equal(f.writes,2);
 set('ready',false);assert.equal(f.raw.wordListState,'force');assert.equal(f.writes,3);
 set('ready',false);assert.equal(f.writes,3);
 set('running');assert.equal(f.raw.wordListState,undefined);assert.equal(f.writes,4);
 set('ready',true);assert.equal(f.raw.wordListState,'force');assert.equal(f.writes,5);
 set('ready',true);assert.equal(f.writes,5);
 set('complete');assert.equal(f.raw.wordListState,undefined);assert.equal(f.writes,6);
 set('preview');assert.equal(f.writes,6);
 set('armed');set('preview');assert.equal(f.raw.wordListState,undefined);assert.equal(f.writes,8);
});
