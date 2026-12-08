const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const src=fs.readFileSync('app/src/main/java/com/zerostreams/app/BrowserPlayerActivity.java','utf8');
test('Vidly Back is handled natively before any provider Back request',()=>{
 const body=src.slice(src.indexOf('public void onBackPressed()'),src.indexOf('@Override protected void onPause()'));
 const start=body.indexOf('VidlyBackPolicy.useNativeExit');
 const end=body.indexOf('requestTvBackStep()');
 assert.ok(start>=0&&end>start);
 const branch=body.slice(start,end);
 assert.match(branch,/mouse\.stop\(\)/);
 assert.match(branch,/confirmExit\(\);\s*return;/);
 assert.doesNotMatch(branch,/wakeControls\(|evaluateJavascript\(/);
 assert.match(src,/if\(isBackKey\(key\).*\n\s*if\(event.getAction\(\)==KeyEvent.ACTION_UP&&!event.isCanceled\(\)\)onBackPressed\(\);\s*\n\s*return true;/);
});
test('Source identity survives provider redirects and resets on deliberate source changes',()=>{
 assert.match(src,/vidlyPlayback=VidlyBackPolicy.isVidlyHost\(Uri.parse\(address\).getHost\(\)\)/);
 assert.match(src,/currentAddress=next;vidlyPlayback=VidlyBackPolicy.isVidlyHost/);
 assert.match(src,/currentAddress=url;vidlyPlayback=VidlyBackPolicy.isVidlyHost/);
 const finish=src.slice(src.indexOf('void onPageFinished'),src.indexOf('void onReceivedError'));
 assert.doesNotMatch(finish,/vidlyPlayback=/);
});
