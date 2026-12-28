const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const android='app/src/main/java/com/zerostreams/app/';
test('TV Vidly entry, recovery and episode switch share the official iframe integration',()=>{
 const player=read(android+'BrowserPlayerActivity.java'),page=read(android+'VidlyEmbedPage.java');
 for(const url of ['address','next','url'])assert.ok(player.includes('loadPlaybackAddress('+url+')'));
 assert.match(player,/if\(vidlyEmbedded\(\)\)/);assert.match(player,/loadDataWithBaseURL\(VidlyEmbedPage.URL/);
 assert.match(page,/allowfullscreen allow=/);assert.match(page,/autoplay; encrypted-media; picture-in-picture/);
 assert.match(page,/VIDLY_PLAYER_EVENT/);assert.match(page,/e.source!==f.contentWindow/);
 assert.match(player,/if\(!vidlyEmbedded\(\)\)currentAddress=url/);
});
test('Live PPV is opt-in on all Android navigation layouts and Windows',()=>{
 const a=read(android+'MainActivity.java'),w=read('windows/ui/app.js'),m=read('windows/main.cjs'),html=read('windows/ui/index.html');
 assert.ok(a.includes('prefs.getBoolean("showLivePpv",false)'));
 assert.equal((a.match(/for\(String tab:visibleNavigationTabs\(/g)||[]).length,5);
 assert.ok(a.includes('putBoolean("showLivePpv",on)'));
 assert.ok(html.includes('data-nav="LiveTV" hidden'));assert.ok(html.includes('id="showLivePpv"'));
 assert.ok(w.includes('button.hidden=state.settings.showLivePpv!==true'));assert.ok(m.includes('showLivePpv:false'));assert.ok(m.includes('showLivePpv:value.showLivePpv===true'));
});
