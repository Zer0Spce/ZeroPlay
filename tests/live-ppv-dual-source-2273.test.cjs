'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),fsp=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const java='app/src/main/java/com/zerostreams/app/';
const {createStore,URLS}=require('../windows/playlist.cjs');
test('Independent source URLs and caches, with unchanged original and IPTV URLs',async()=>{
 assert.equal(URLS.LiveTV,'https://raw.githubusercontent.com/Zer0Spce/ZeroStreams/main/playlist.m3u');
 assert.equal(URLS.LiveTV2,'https://raw.githubusercontent.com/Zer0Spce/ZeroStreams/refs/heads/main/PPV.m3u');
 assert.equal(URLS.IPTV,'https://raw.githubusercontent.com/Zer0Spce/ZeroStreams/main/IPTV.m3u');
 const dir=await fsp.mkdtemp(path.join(os.tmpdir(),'zero-ppv-'));
 const calls=[];let fail=false;
 try{
 const store=createStore(dir,async url=>{calls.push(url);if(fail)throw Error('offline');const name=url===URLS.LiveTV?'One':'Two';return new Response('#EXTM3U\n#EXTINF:-1,'+name+'\nhttps://example.com/'+name+'.m3u8');});
 await Promise.all([store.get('LiveTV'),store.get('LiveTV2')]);
 assert.equal(store.select('LiveTV',0).name,'One');assert.equal(store.select('LiveTV2',0).name,'Two');
 assert.equal(calls.length,2);await store.get('LiveTV2');assert.equal(calls.length,2);
 fail=true;assert.equal((await store.get('LiveTV2',true)).channels[0].name,'Two');
 assert.equal(store.select('LiveTV',0).name,'One');
 assert.notEqual(await fsp.readFile(path.join(dir,'LiveTV.m3u'),'utf8'),await fsp.readFile(path.join(dir,'LiveTV2.m3u'),'utf8'));
 }finally{await fsp.rm(dir,{recursive:true,force:true});}
});
test('Android and Windows route channel selection through the active source',()=>{
 const a=read(java+'MainActivity.java'),p=read(java+'LivePlayerActivity.java'),s=read(java+'PpvSource2.java'),w=read('windows/ui/app.js');
 assert.match(a,/ppvSource2=false/);assert.match(a,/playlistKey\(\)/);
 assert.match(a,/putExtra\("ppvSource2",section\.equals\("LiveTV2"\)\)/);
 assert.match(p,/PpvSource2\.cached\(getApplicationContext\(\)\)/);
 assert.match(s,/livetv-source2\.m3u/);
 assert.match(w,/let ppvSource2=false/);assert.match(w,/livePlay\(playlistSection\(\),/);
 assert.match(w,/Source 1/);assert.match(w,/Source 2/);
});
