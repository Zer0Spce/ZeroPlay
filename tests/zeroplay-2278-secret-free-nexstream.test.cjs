'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
test('Native release does not bundle private NexStream credentials',()=>{
 const workflows=path.join(root,'.github/workflows');
 for(const file of fs.readdirSync(workflows).filter(n=>/\.ya?ml$/.test(n)))assert.doesNotMatch(fs.readFileSync(path.join(workflows,file),'utf8'),/secrets\.NEXSTREAM_API_KEY|writeFileSync\([^\n]*nexstream-build-key/,file);
 assert.doesNotMatch(read('app/build.gradle'),/NEXSTREAM_API_KEY/);
 assert.doesNotMatch(read('windows/playback-sources.cjs'),/nexstream-build-key/);
 assert.ok(JSON.parse(read('windows/package.json')).build.files.includes('!nexstream-build-key.cjs'));
});
test('Native selections exclude NexStream and old saved preferences fall back',()=>{
 const sources=require('../windows/playback-sources.cjs'),intel=require('../windows/source-intelligence.cjs');
 assert.ok(!sources.sources.some(s=>s.id==='nexstream'));
 assert.equal(sources.source('nexstream').id,'vidstuck');
 assert.ok(!intel.ONLINE.includes('nexstream'));
 assert.doesNotMatch(read('windows/ui/app.js'),/\['nexstream','NexStream'\]/);
 const android=read('app/src/main/java/com/zerostreams/app/PlaybackSources.java');
 assert.doesNotMatch(android,/IDS=\{[^}]*"nexstream"/);
 assert.doesNotMatch(android,/BuildConfig\.NEXSTREAM_API_KEY/);
});
