'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
test('all app transitions remain enabled regardless of device reduced-motion preference',()=>{
 assert.doesNotMatch(html,/prefers-reduced-motion/i);
 assert.match(html,/#more circle:first-child,#more circle:last-child\{opacity:1;transition: opacity 2s ease-in-out;\}/);
 assert.match(html,/#app:not\(\.scene-home\) #thread-actions\{\s*animation:motion2Fade \.38s/);
 assert.match(html,/animation:cursorBlinkV4 1\.06s linear infinite/);
});
test('all conversation entry animations affect only opacity, in the IPA and PWA',()=>{
 const keyframe=html.match(/@keyframes motion2Fade\{0%\{([^}]*)\}100%\{([^}]*)\}\}/);
 assert.deepEqual(keyframe.slice(1),['opacity:0','opacity:1']);
 const css=html.slice(html.indexOf('/* 3) Envio:'),html.indexOf('/* 5) Cabecalho'));
 const expected=[
  ['#app.scene-thinking #bubble-row','.52s'],
  ['#app.scene-thinking #thinking','.45s'],
  ['#app.scene-list #answerIntro','.42s'],
  ['#app.scene-list #list .row.reply-stream-row','.38s'],
  ['html.joaninha-native #app.scene-end #list .row.reply-stream-row','.38s'],
  ['#app.scene-end #actions','.42s'],
  ['#app:not(.scene-home) #thread-actions','.38s']
 ];
 for(const [selector,duration] of expected){
  const start=html.indexOf(selector+'{\n animation:motion2Fade '+duration);
  assert.ok(start>=0,selector);
  const declarations=html.slice(start,html.indexOf('}',start));
  assert.doesNotMatch(declarations,/transform|translate|scale|margin|padding|height|width|\btop:|\bleft:/);
 }
 assert.doesNotMatch(css,/motion2Rise|motion2Bubble|nativeMessageEntry/);
 assert.match(html,/@keyframes reply-stream-in\{from\{opacity:0\}to\{opacity:1\}\}/);
 assert.match(html,/const REPLY_FADE_MS=250,REPLY_TOKEN_GAP_MS=40,REPLY_ROW_GAP_MS=110,REPLY_ROW_FADE_MS=380;/);
 // The intended conversation scroll and drawer movement are preserved.
 assert.match(html,/function focusFollowupTurn\(\)/);
 assert.match(html,/duration=420/);
 assert.match(html,/#app\.drawer-open #page\{transform:translateX/);
});
