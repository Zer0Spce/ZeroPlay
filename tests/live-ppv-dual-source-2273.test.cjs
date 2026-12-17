'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const java='app/src/main/java/com/zerostreams/app/';
test('PPV exposes one playlist only across Android and Windows',()=>{
 const main=read(java+'MainActivity.java'),player=read(java+'LivePlayerActivity.java');
 assert.equal(fs.existsSync(path.join(root,java+'PpvSource2.java')),false,'Source 2 implementation removed');
 const store=read('windows/playlist.cjs'),ui=read('windows/ui/app.js'),desktop=read('windows/main.cjs');
 for(const source of [main,player,store,ui])assert.doesNotMatch(source,/PpvSource2|ppvSource2|LiveTV2|data-ppv-source/);
 assert.match(main,/PlaylistStore\.fetch\(getApplicationContext\(\),live\)/);
 assert.match(player,/PlaylistStore\.cached\(getApplicationContext\(\),live\)/);
 assert.match(store,/LiveTV:'https:\/\/raw\.githubusercontent\.com\/Zer0Spce\/ZeroStreams\/main\/playlist\.m3u'/);
 assert.match(desktop,/section==='LiveTV2'/,'legacy cached route is rejected');
});
test('actor profiles show movie credits only',()=>{
 const api=read(java+'ContentApi.java'),filmography=read(java+'PersonFilmographyActivity.java'),ui=read('windows/ui/app.js');
 assert.match(api,/\/person\/"\+personId\+"\/movie_credits/);
 assert.doesNotMatch(api,/\/person\/"\+personId\+"\/combined_credits/);
 assert.match(filmography,/Movie credits · TMDB/);
 assert.match(ui,/api\('\/person\/'\+id\+'\/movie_credits'\)/);
 assert.doesNotMatch(ui,/combined_credits/);
});
