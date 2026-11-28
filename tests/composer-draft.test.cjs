'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const source=html.slice(html.indexOf(' function draftLineCount('),html.indexOf(' // Re-measure on orientation'));
function harness(){
 const values={},classes=new Set();
 const state={width:220,contentWidth:0,contentHeight:23,visibleTop:100,visibleBottom:126,caretTop:102,caretBottom:124};
 const inputLine={scrollTop:0,get scrollHeight(){return state.contentHeight},
  getBoundingClientRect:()=>({top:state.visibleTop,bottom:state.visibleBottom})};
 const context=vm.createContext({draft:'',keyboard:true,inputLine,
  compactDraftMeasure:{get scrollWidth(){return state.contentWidth},get clientWidth(){return state.width}},
  cursor:{getBoundingClientRect:()=>({top:state.caretTop,bottom:state.caretBottom})},
  composer:{classList:{toggle(name,on){if(on)classes.add(name);else classes.delete(name)}}},
  app:{style:{setProperty(name,value){values[name]=value}}},
  getComputedStyle:()=>({lineHeight:'23px'})});
 vm.runInContext(source,context);
 return {state,values,classes,inputLine,context,run(text,keyboard=true){context.draft=text;context.keyboard=keyboard;context.resizeComposer()}};
}
test('automatic soft wrapping expands by actual rendered lines, with a four-line cap',()=>{
 const r=harness();
 for(const n of [1,2,3,4,5,25]){
  r.state.contentHeight=n*23;r.state.contentWidth=500;
  r.run('one long draft without enter');
  assert.equal(r.values['--input-extra'],((Math.min(n,4)-1)*23)+'px');
 }
 assert.equal(r.context.draftLineCount(25,23),1);
 assert.equal(r.context.draftLineCount(48,23),2);
});
test('long draft retains full-width two-row layout when closing the keyboard',()=>{
 const r=harness();
 r.state.contentWidth=480;r.state.contentHeight=69;
 r.run('Texto longo',true);
 assert.ok(r.classes.has('expanded-draft'));
 assert.equal(r.values['--input-extra'],'46px');
 assert.equal(r.values['--closed-draft-extra'],'0px');
 r.run('Texto longo',false);
 assert.ok(r.classes.has('expanded-draft'));
 assert.equal(r.values['--closed-draft-extra'],'88px');
 assert.equal(r.values['--input-extra'],'46px');
 // Explicit line breaks also require the wide layout, even for two short lines.
 r.state.contentWidth=30;r.state.contentHeight=46;r.run('a\nb',false);
 assert.ok(r.classes.has('expanded-draft'));
 assert.equal(r.values['--closed-draft-extra'],'65px');
});
test('short and empty drafts restore compact layout and remove scroll clearance',()=>{
 const r=harness();
 r.state.contentWidth=600;r.state.contentHeight=115;r.run('long draft',false);
 r.state.contentWidth=70;r.state.contentHeight=23;r.inputLine.scrollTop=45;r.run('Oi',false);
 assert.ok(!r.classes.has('expanded-draft'));
 assert.equal(r.values['--input-extra'],'0px');
 assert.equal(r.values['--closed-draft-extra'],'0px');
 assert.equal(r.inputLine.scrollTop,0);
 r.run('',true);
 assert.equal(r.values['--input-extra'],'0px');
 assert.equal(r.inputLine.scrollTop,0);
});
test('caret follows editing beyond the four-line cap by scrolling only the visible text',()=>{
 const r=harness();
 r.state.contentWidth=700;r.state.contentHeight=230;
 r.state.visibleBottom=195;r.state.caretTop=243;r.state.caretBottom=265;
 r.run('a long draft');
 assert.equal(r.inputLine.scrollTop,70);
 r.state.caretTop=80;r.state.caretBottom=102;r.run('a long draft');
 assert.equal(r.inputLine.scrollTop,50);
 assert.match(html,/#text-field \.input-line\{width:100%;min-width:0;overflow:hidden;max-height:26px\}/);
 assert.match(html,/#app\.keyboard-on #composer,#composer\.expanded-draft\{height:calc\(91px \+ var\(--input-extra,0px\)\)/);
 assert.match(html,/#app\.keyboard-on #text-field,#composer\.expanded-draft #text-field\{[^]*?overflow:hidden/);
 assert.doesNotMatch(source,/scrollIntoView|scroller\.scrollTop|window\.scroll/);
});
