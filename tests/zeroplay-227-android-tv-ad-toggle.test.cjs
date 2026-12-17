'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const main=fs.readFileSync('app/src/main/java/com/zerostreams/app/MainActivity.java','utf8');
const player=fs.readFileSync('app/src/main/java/com/zerostreams/app/BrowserPlayerActivity.java','utf8');
test('Android mobile and TV Home do not expose the player ad toggle',()=>{
 const home=main.slice(main.indexOf('void renderHome22('),main.indexOf('void renderHome22(')+1400);
 assert.doesNotMatch(home,/homeAdBlockingSwitch|Block player ads/);
 assert.doesNotMatch(main,/void homeAdBlockingSwitch\(\)/);
});
test('Android TV WebView ad filtering remains on with existing settings',()=>{
 assert.doesNotMatch(main,/homeAdBlockingSwitch|Block player ads/);
 assert.match(player,/prefs\.getBoolean\("blockAds",true\)/);
 assert.match(player,/blockAds&&AdBlockRules\.blocks/);
 assert.match(main,/Block ads in external video players/);
});
