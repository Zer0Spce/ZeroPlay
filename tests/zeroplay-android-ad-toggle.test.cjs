'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const main=fs.readFileSync('app/src/main/java/com/zerostreams/app/MainActivity.java','utf8');
const player=fs.readFileSync('app/src/main/java/com/zerostreams/app/BrowserPlayerActivity.java','utf8');
test('Android mobile Home hides the player ad toggle while preserving player blocking',()=>{
 assert.doesNotMatch(main,/homeAdBlockingSwitch|Block player ads/);
 assert.match(main,/Player ad filtering stays enabled by default/);
 assert.match(player,/prefs\.getBoolean\("blockAds",true\)/);
});
test('Player honors the saved toggle, including trusted streams and QR scanning',()=>{
 assert.match(player,/blockAds=!reader&&prefs\.getBoolean\("blockAds",true\)/);
 assert.doesNotMatch(player,/blockAds=true;/);
 assert.match(player,/if\(blockAds\)adScan=new PlayerAdScan\(this,web\)/);
 assert.match(player,/if\(blockAds&&!request\.isForMainFrame\(\)&&AdBlockRules\.blocks/);
 assert.match(player,/blockAds&&AdBlockRules\.blocks/);
 assert.match(player,/recreate\(\);/);
});
test('Player protection is not represented as system-wide VPN functionality',()=>{
 assert.match(player,/prefs\.getBoolean\("blockAds",true\)/);
 assert.doesNotMatch(main,/VpnService\.prepare|BIND_VPN_SERVICE/);
});
