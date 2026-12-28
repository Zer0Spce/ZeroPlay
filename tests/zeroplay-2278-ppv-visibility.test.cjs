'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const java='app/src/main/java/com/zerostreams/app/';
test('all Android navigation builders, including production Modern override, filter PPV through the persisted setting',()=>{
 const main=read(java+'MainActivity.java'),fixed=read(java+'FixedMainActivity.java'),presentation=read(java+'PresentationMainActivity.java');
 assert.match(main,/boolean showLivePpv\(\)\{return prefs\.getBoolean\("showLivePpv",false\);\}/);
 assert.match(main,/if\(!tab\.equals\("LiveTV"\)\|\|showLivePpv\(\)\)visible\.add\(tab\)/);
 assert.match(main,/putBoolean\("showLivePpv",on\)\.commit\(\)/);
 assert.match(main,/if\(tab\.equals\("LiveTV"\)&&!showLivePpv\(\)\)tab="Home"/);
 assert.match(fixed,/void addGoogleNavigation\(LinearLayout body\)/);
 assert.match(fixed,/for\(String tab:visibleNavigationTabs\("Search","Home","Movies","Series","IPTV","LiveTV","Live Sports","Downloads"\)\)/);
 assert.match(presentation,/super\.addGoogleNavigation\(body\);/);
 const builders=fs.readdirSync(path.join(root,java)).filter(n=>n.endsWith('MainActivity.java'));
 let count=0;
 for(const file of builders){
   const src=read(java+file);
   assert.doesNotMatch(src,/for\s*\(String tab\s*:\s*new String\[\]\s*\{[^}]*"LiveTV"/,file+' must use shared preference filter');
   assert.doesNotMatch(src,/modernTab\("LiveTV"/,file+' must not create PPV directly');
   count+=(src.match(/for\(String tab:visibleNavigationTabs\([^)]*"LiveTV"/g)||[]).length;
 }
 assert.equal(count,6,'five base layouts plus actual production Modern override');
});
test('Windows persists preference and packaged smoke checks actual show/hide in every layout',()=>{
 const m=read('windows/main.cjs'),w=read('windows/ui/app.js'),h=read('windows/ui/index.html'),css=read('windows/ui/layouts.css');
 assert.match(h,/data-nav="LiveTV" hidden/);assert.match(h,/id="showLivePpv"/);
 assert.match(m,/showLivePpv:false/);assert.match(m,/showLivePpv:value.showLivePpv===true/);
 assert.match(w,/button\.hidden=state\.settings\.showLivePpv!==true/);
 assert.match(css,/:root aside button\[data-nav="LiveTV"\]\[hidden\]\{display:none!important\}/);
 assert.match(m,/for\(const layout of \['youtube','google','flix','classic'\]\)/);
 assert.match(m,/for\(const enabled of \[false,true\]\)/);assert.match(m,/getComputedStyle\(node\)\.display/);
 assert.match(m,/ZERO_WINDOWS_PPV_VISIBILITY_PASS/);
});
