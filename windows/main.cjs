const {app,BrowserWindow,WebContentsView,screen,ipcMain,session,shell,safeStorage,Menu,dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const versions=require('./version-manager.cjs');
const sourceIntelligence=require('./source-intelligence.cjs');
const watchlistModel=require('./ui/watchlist-2260.js');
const {RequestCoalescer}=require('./api-request-coalescer-2260.cjs');
const tmdbRequests=new RequestCoalescer(48);
const {PlayerHost}=require('./player-host.cjs');
const {OfflineHost}=require('./offline-host.cjs');
const offlineMedia=require('./offline-media.cjs');
const playlists=require('./playlist.cjs');let playlistStore,liveSelection;const sportsModule=require('./sports.cjs');let sportsStore,sportsSelection,sportsHtmlServer;

const liveURL=pathToFileURL(path.join(__dirname,'ui/live-player.html')).href;
const offlineURL=pathToFileURL(path.join(__dirname,'ui/offline-player.html')).href;
const sources=require('./playback-sources.cjs');
const {themes}=require('./themes.cjs');
const {RawCast}=require('./rawcast.cjs');let rawcast,downloads,torrentSearchSettings;
function rawcastKey(){if(state.rawcastKey&&safeStorage.isEncryptionAvailable())try{return safeStorage.decryptString(Buffer.from(state.rawcastKey,'base64'));}catch{}return !app.isPackaged?process.env.RAWCAST_API_KEY||'':'';}

const core=require('./core.cjs'),{Worker}=require('node:worker_threads');
let config={};try{config=require('./generated-config.json');}catch{}
let sportsSession;
let main,player,toolbar,playerHost,current,scanTimer,cursorTimer,qrWorker,scanning=false,state,file,guard,lastProgress=0,offlineSelection;
// ZERO22_WINDOWS_CORE
let miniBounds=null,currentPlaybackSource='vidstuck',sourceRecoveryAttempted=false,lastVerifiedPlaybackKey='';
let uiURL,uiServer;
const toolsURL=pathToFileURL(path.join(__dirname,'ui/player-tools.html')).href;
const smoke=process.argv.includes('--smoke-test');
const {cleanLegacySportsCache}=require('./sports-cache.cjs');
const dataRoot=require('./data-directory.cjs').dataDirectory(app.getPath('appData'));fs.mkdirSync(dataRoot,{recursive:true});app.setPath('userData',dataRoot);const sportsCacheFailures=cleanLegacySportsCache(dataRoot);
const homePanelIds=['clock','featured','top10','continue','upnext','because','watchlist','tonight','hidden','upcoming','providers','recommended','trending','popular','series','now','airing','action','comedy','horror','animation','anime','adventure','crime','documentary','drama','family','fantasy','history','music','mystery','romance','scifi','thriller','war','western','tvmovie','thrillers','recent','different','classics'];
function normalizeHomePanelOrder(value){const out=[];for(const id of Array.isArray(value)?value:[])if(homePanelIds.includes(id)&&!out.includes(id))out.push(id);for(const id of homePanelIds)if(!out.includes(id))out.push(id);return out;}
const channelKey=(section,c)=>require('node:crypto').createHash('sha256').update(section+'|'+c.name+'|'+c.group).digest('hex');
const defaults=()=>({liveFavorites:[],favorites:[],planned:[],history:[],positions:{},searches:[],collections:{},notInterested:[],profiles:{},activeProfile:'Default',sourceHealth:{},settings:{region:'US',gain:1,theme:'dark',uiLayout:'youtube',source:'vidstuck',showLivePpv:false,rawcastPlayback:false,uiAnimations:true,focusInfo:true,focusTrailer:true,homepageTrailer:true,previewDelay:2000,carouselSource:'popular',homePanels:['clock','featured','top10','providers','continue','upnext','because','watchlist','tonight','hidden','trending','recommended','thrillers','recent','different','classics','popular','series','now','airing'],homePanelOrder:homePanelIds.slice(),performanceMode:false,artQuality:'auto',autoSourceRecovery:false,autoBestSource:false,autoplayNext:true,skipIntroSeconds:90,skipRecapSeconds:45},customKey:''});
function personalSnapshot(){return {favorites:state.favorites||[],planned:state.planned||[],history:state.history||[],positions:state.positions||{},searches:state.searches||[],collections:state.collections||{},notInterested:state.notInterested||[]};}
function applyPersonal(value={}){state.favorites=Array.isArray(value.favorites)?value.favorites:[];state.planned=Array.isArray(value.planned)?value.planned:[];state.history=Array.isArray(value.history)?value.history:[];state.positions=value.positions&&typeof value.positions==='object'?value.positions:{};state.searches=Array.isArray(value.searches)?value.searches:[];state.collections=value.collections&&typeof value.collections==='object'?value.collections:{};state.notInterested=Array.isArray(value.notInterested)?value.notInterested:[];}
function ensureProfiles(){if(!state.profiles||typeof state.profiles!=='object'||Array.isArray(state.profiles))state.profiles={};if(!state.activeProfile)state.activeProfile='Default';}
function profileSwitch(name){ensureProfiles();name=String(name||'').trim();if(!/^[A-Za-z0-9 _-]{1,24}$/.test(name)||name==='__proto__'||name==='constructor')throw Error('Invalid profile');state.profiles[state.activeProfile]=personalSnapshot();applyPersonal(state.profiles[name]||{});state.activeProfile=name;}
function profileAdd(name){ensureProfiles();name=String(name||'').trim();if(!/^[A-Za-z0-9 _-]{1,24}$/.test(name)||name==='__proto__'||name==='constructor')throw Error('Use 1–24 letters, numbers, spaces, _ or -');if(!state.profiles[name]&&name!==state.activeProfile)state.profiles[name]={favorites:[],planned:[],history:[],positions:{},searches:[],collections:{},notInterested:[]};}
function profileRemove(name){ensureProfiles();name=String(name||'');if(name==='Default'||name===state.activeProfile)throw Error('Cannot delete the active or Default profile');delete state.profiles[name];}
const catalogCacheDir=path.join(dataRoot,'tmdb-cache-v2');fs.mkdirSync(catalogCacheDir,{recursive:true});const catalogMemory=new Map();
function apiCacheKey(route,params){return require('node:crypto').createHash('sha256').update(route+'|'+JSON.stringify(params||{})).digest('hex');}
function apiCacheRead(id,maxAge=7*24*60*60*1000){const mem=catalogMemory.get(id);if(mem&&Date.now()-mem.at<maxAge)return mem;try{const target=path.join(catalogCacheDir,id+'.json'),stat=fs.statSync(target);if(Date.now()-stat.mtimeMs>maxAge)return null;const row={at:stat.mtimeMs,data:JSON.parse(fs.readFileSync(target,'utf8'))};catalogMemory.set(id,row);return row;}catch{return null;}}
function apiCacheWrite(id,data){const row={at:Date.now(),data};catalogMemory.set(id,row);while(catalogMemory.size>120)catalogMemory.delete(catalogMemory.keys().next().value);try{const target=path.join(catalogCacheDir,id+'.json'),temp=target+'.tmp';fs.writeFileSync(temp,JSON.stringify(data));fs.renameSync(temp,target);}catch{}}
function sourceHealth(id){state.sourceHealth=state.sourceHealth||{};return state.sourceHealth[id]||(state.sourceHealth[id]={ok:0,fail:0,load:0});}
function recordSource(id,outcome,load=0){
  const kind=outcome===true?'progress':outcome===false?'failure':outcome;
  state.sourceHealth=sourceIntelligence.touch(state.sourceHealth||{},id,kind,load);
  persist();
}
function bestSource(fallback='vidstuck'){
  if(state.settings.autoBestSource===false)return fallback;
  return sourceIntelligence.best(state.sourceHealth||{},fallback);
}
function persist(){const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify(state));fs.renameSync(temp,file);}
function key(){if(state.customKey&&safeStorage.isEncryptionAvailable())try{return safeStorage.decryptString(Buffer.from(state.customKey,'base64'));}catch{}return config.tmdbKey||process.env.TMDB_API_KEY||'';}
function torrentSearchSettingsConfig(){let key='';try{if(state.torrentSearchSettingsKey&&safeStorage.isEncryptionAvailable())key=safeStorage.decryptString(Buffer.from(state.torrentSearchSettingsKey,'base64'));}catch{}return {...state.settings.torrentSearchSettings,key};}
function snapshot(){if(state.settings.source==='nexstream')state.settings.source='vidstuck';if(state.settings.rawcastPlayback!==true&&state.settings.source==='rawcast')state.settings.source='vidstuck';const {customKey,rawcastKey:secret,torrentSearchSettingsKey:privateTspSearchProvider,...publicState}=state;return {...publicState,torrentSearchSettings:{...state.settings.torrentSearchSettings,saved:!!privateTspSearchProvider},themes,rawcast:{hasKey:!!rawcastKey(),saved:!!secret,masked:secret?'rc_live_••••••••••••':''},hasKey:!!key(),version:versions.publicVersion(app.getVersion())};}
function trusted(event){if(event.sender!==main?.webContents||event.senderFrame?.url!==uiURL)throw Error('Untrusted request');}
function playerOrigin(url){return sources.trusted(url);}
async function api(route,params={}){
  if(!core.endpoint(route))throw Error('Unsupported catalog request');
  const apiKey=key();
  if(!apiKey)throw Error('Add your TMDB API key in Settings.');
  const id=apiCacheKey(route,params),cached=apiCacheRead(id,5*60*1000);
  if(cached)return cached.data;
  return tmdbRequests.run(id,async()=>{
    const recent=apiCacheRead(id,5*60*1000);
    if(recent)return recent.data;
    const url=new URL('https://api.themoviedb.org/3'+route);
    url.searchParams.set('api_key',apiKey);
    url.searchParams.set('include_adult','false');
    const allowed=new Set(['query','page','append_to_response','watch_region','with_watch_providers',
      'with_watch_monetization_types','sort_by','with_genres','with_original_language','include_video',
      'primary_release_date.lte','primary_release_date.gte','first_air_date.lte','first_air_date.gte',
      'vote_average.gte','vote_count.gte','with_runtime.lte','with_origin_country']);
    for(const [name,value]of Object.entries(params||{}))
      if(allowed.has(name)&&typeof value!=='object'&&String(value).length<=300)
        url.searchParams.set(name,String(value));
    try{
      const response=await fetch(url,{signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error(response.status===401?'TMDB key rejected. Check Settings.':
        response.status===429?'TMDB rate limit reached. Try again shortly.':'TMDB is unavailable. Try again.');
      const data=await response.json();
      apiCacheWrite(id,data);
      return data;
    }catch(error){
      const stale=apiCacheRead(id);
      if(stale)return stale.data;
      throw error;
    }
  });
}
function refresh(){if(main&&!main.isDestroyed())main.webContents.send('refresh');}
function installPlayerScripts(contents){
  try{contents.debugger.attach('1.3');contents.debugger.sendCommand('Page.enable').then(()=>contents.debugger.sendCommand('Page.addScriptToEvaluateOnNewDocument',{source:guard})).catch(()=>{});}catch{}
  const inject=()=>{for(const frame of contents.mainFrame.framesInSubtree)frame.executeJavaScript(guard).catch(()=>{});};
  contents.on('dom-ready',inject);contents.on('did-frame-finish-load',inject);
}
async function scanAd(){
  if(scanning||!player||player.webContents.isDestroyed()||!main.isVisible()||main.isMinimized())return;
  scanning=true;
  try{
    const image=(await player.webContents.capturePage()).resize({width:1280});const size=image.getSize(),raw=image.toBitmap();
    if(!qrWorker){scanning=false;return;}
    const copy=Uint8Array.from(raw);qrWorker.postMessage({raw:copy,width:size.width,height:size.height},[copy.buffer]);
  }catch{scanning=false;}
}
function closePlayer(){
  if(!player)return;const host=playerHost;player=null;toolbar=null;playerHost=null;current=null;liveSelection=null;offlineSelection=null;sportsSelection=null;sportsHtmlServer?.close();sportsHtmlServer=null;
  const endedSession=sportsSession;sportsSession=null;if(endedSession)Promise.allSettled([endedSession.clearCache(),endedSession.clearStorageData()]).catch(()=>{});
  clearInterval(scanTimer);clearInterval(cursorTimer);if(qrWorker)qrWorker.terminate();qrWorker=null;scanning=false;host.close();
  if(main&&!main.isDestroyed()){main.setTitle('ZeroPlay');main.webContents.focus();refresh();}
}
async function openPlayer(value,selected,fixture,prepare=false,sourceOverride,recovering=false){
  value=core.cleanItem(value);let requestedSource=["vidstuck","zxcstream","embedwave","vidsrc-sh","vidrock","vidnest","vidrift","embedmaster","vidfast","vidapi","mappletv","vidly","vidcore","chillflix","rawcast"].includes(sourceOverride)?sourceOverride:(state.settings.source||"vidstuck");if(!sourceOverride&&state.settings.autoBestSource===true)requestedSource=bestSource(requestedSource);const playbackSource=requestedSource==="rawcast"&&state.settings.rawcastPlayback!==true?"vidstuck":requestedSource;currentPlaybackSource=playbackSource;sourceRecoveryAttempted=recovering;lastVerifiedPlaybackKey='';const playerLoadStarted=Date.now();const saved=state.positions[core.key(value)];let position=selected?core.episode(selected):saved||{};
  if(selected&&saved&&saved.season===position.season&&saved.episode===position.episode)position=saved;
  if(playbackSource==='rawcast'&&state.settings.rawcastPlayback===true&&!fixture){if(!rawcastKey())throw Error('RawCast key required. Enable RawCast and add your key in Settings. Streaming uses your limited API quota.');const media=await rawcast.stream(value,core.episode(position));await openLive('RawCast',0,{name:value.title,...media,headers:{},vod:true,rawcastItem:value,rawcastEpisode:core.episode(position),start:position.timestamp||0});current=value;core.record(state,value,position);persist();refresh();return;}
  closePlayer();
  current=value;core.record(state,value,position);persist();refresh();
  guard='window.__zeroTv=false;window.__zeroBlockAds=true;window.__zeroGain='+state.settings.gain+';'+fs.readFileSync(path.join(__dirname,'assets/player-guard.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'assets/mappletv-guard-267.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'assets/vidrift-idle-227.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'assets/player-exit.js'),'utf8')+'\n'+fs.readFileSync(path.join(__dirname,'assets/player-22.js'),'utf8')+"\nif(!window.__zeroDesktopMouse){window.__zeroDesktopMouse=true;let last=0;document.addEventListener('mousemove',()=>{if(Date.now()-last<350)return;last=Date.now();if(window.__zeroRemoteActivity)window.__zeroRemoteActivity();});}";
  player=new WebContentsView({webPreferences:{partition:'persist:player',preload:path.join(__dirname,'player-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  toolbar=new WebContentsView({webPreferences:{preload:path.join(__dirname,'player-tools.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  player.setBackgroundColor('#000000');toolbar.setBackgroundColor('#101621');
  const view=player,contents=view.webContents;
  playerHost=new PlayerHost(main,view,toolbar,{toolbar:false});installPlayerScripts(contents);
  toolbar.webContents.setWindowOpenHandler(()=>({action:'deny'}));toolbar.webContents.on('will-navigate',event=>event.preventDefault());
  await toolbar.webContents.loadFile(path.join(__dirname,'ui/player-tools.html'));toolbar.webContents.send('player-title',value.title);
  main.setTitle(value.title+' — ZeroPlay');
  qrWorker=new Worker(path.join(__dirname,'qr-worker.cjs'));scanning=false;
  qrWorker.on('message',confirmed=>{scanning=false;if(confirmed&&!contents.isDestroyed())for(const frame of contents.mainFrame.framesInSubtree)frame.executeJavaScript('if(window.__zeroDismissQrAd)window.__zeroDismissQrAd();').catch(()=>{});});
  qrWorker.on('error',()=>{scanning=false;});
  contents.setWindowOpenHandler(()=>({action:'deny'}));
  const check=(event,url)=>{if(!playerOrigin(url))event.preventDefault();};contents.on('will-navigate',(event,url)=>{check(event,url);try{const u=new URL(url);if(['vidstuck.st','zxcstream.cc','embedwave.cc','vidsrc.sh','vidrock.to','vidnest.fun','embed.vidrift.net','api.codespecters.com','embedmaster.link','vidfast.vc','vaplayer.ru','mapple.fun','vidly.pro','vidcore.org','www.chillflix.pw'].includes(u.hostname)&&!(u.hostname==='zxcstream.cc'?u.pathname.startsWith('/player/'):['vidrock.to','vidnest.fun','vidfast.vc','vidly.pro'].includes(u.hostname)?/^\/(movie|tv)\//.test(u.pathname):u.hostname==='mapple.fun'?/^\/watch\/(movie|tv)\//.test(u.pathname):u.hostname==='embedmaster.link'?/^\/(movie|tv)\//.test(u.pathname):u.pathname.startsWith('/embed/'))){event.preventDefault();if(player===view)closePlayer();}}catch{}});contents.on('will-redirect',check);
  let backPending=false;
  contents.on('before-input-event',async(event,input)=>{
    if(input.type!=='keyDown'||player!==view)return;
    if(input.key==='F11'){event.preventDefault();await playerHost.toggleFullscreen();return;}
    if(input.key===' '||input.code==='Space'){event.preventDefault();await contents.executeJavaScript('window.__zeroTogglePlayback&&window.__zeroTogglePlayback()').catch(()=>{});return;}
    if(input.key==='ArrowLeft'){event.preventDefault();await contents.executeJavaScript('window.__zeroSeekBy&&window.__zeroSeekBy(-10)').catch(()=>{});return;}
    if(input.key==='ArrowRight'){event.preventDefault();await contents.executeJavaScript('window.__zeroSeekBy&&window.__zeroSeekBy(10)').catch(()=>{});return;}
    if(String(input.key).toLowerCase()==='m'){event.preventDefault();await contents.executeJavaScript('window.__zeroToggleMute&&window.__zeroToggleMute()').catch(()=>{});return;}
    if(String(input.key).toLowerCase()==='p'){event.preventDefault();toggleMiniPlayer();return;}
    if(input.key==='Escape'||input.key==='BrowserBack'){
      event.preventDefault();if(input.isAutoRepeat)return;
      if(backPending)return;backPending=true;
      let handled=false;try{handled=await contents.executeJavaScript('window.__zeroDismissMenus ? window.__zeroDismissMenus() : false');}catch{}
      backPending=false;if(player===view&&!handled)closePlayer();
      return;
    }
    playerHost?.activity();
  });
  contents.on('did-finish-load',()=>{if(player===view)recordSource(playbackSource,'load',Date.now()-playerLoadStarted);});contents.on('did-fail-load',(_event,code)=>{if(code===-3||player!==view)return;recordSource(playbackSource,false);if(state.settings.autoSourceRecovery===true&&!sourceRecoveryAttempted&&playbackSource!=='rawcast'){sourceRecoveryAttempted=true;const alternate=sourceIntelligence.next(state.sourceHealth||{},playbackSource,[],state.settings.source||'vidstuck');if(alternate)setTimeout(()=>{if(player===view)openPlayer(value,selected,fixture,false,alternate,true).catch(()=>{});},350);}});
  contents.on('render-process-gone',()=>{if(player===view){recordSource(playbackSource,false);closePlayer();}});
  cursorTimer=setInterval(()=>{if(!playerHost||main.isDestroyed()||!main.isFocused())return;const cursor=screen.getCursorScreenPoint(),bounds=main.getContentBounds();if(cursor.x>=bounds.x&&cursor.x<bounds.x+bounds.width&&cursor.y>=bounds.y&&cursor.y<bounds.y+12)playerHost.activity();},200);
  scanTimer=setInterval(scanAd,3500);
  try{if(fixture&&smoke)await contents.loadFile(fixture);else await contents.loadURL(core.playerUrl(value,position,playbackSource));contents.focus();}catch(error){if(player===view)closePlayer();throw error;}

}
function toggleMiniPlayer(){if(!main||main.isDestroyed()||!player)return false;if(miniBounds){main.setAlwaysOnTop(false);main.setBounds(miniBounds);miniBounds=null;return false;}miniBounds=main.getBounds();const work=screen.getDisplayMatching(miniBounds).workArea;const width=Math.min(520,Math.max(420,Math.round(work.width*.32))),height=Math.round(width*9/16)+70;main.setBounds({x:work.x+work.width-width-18,y:work.y+work.height-height-18,width,height});main.setAlwaysOnTop(true,'floating');return true;}
async function openSports(id,index){
 const event=sportsStore.select(id,index);closePlayer();sportsSelection={id,index};const isolated=session.fromPartition('live-sports-'+require('node:crypto').randomUUID(),{cache:false});sportsSession=isolated;
 // Keep sports isolated while applying the same ad filtering as movie playback.
 isolated.webRequest.onBeforeRequest((details,callback)=>{let cancel=false;try{cancel=core.blocked(new URL(details.url).hostname);}catch{}callback({cancel});});
 isolated.on('will-download',event=>event.preventDefault());
 isolated.setPermissionRequestHandler((contents,permission,callback)=>callback(permission==='fullscreen'&&contents===player?.webContents));
 isolated.setPermissionCheckHandler((contents,permission)=>permission==='fullscreen'&&contents===player?.webContents);
 player=new WebContentsView({webPreferences:{session:isolated,preload:path.join(__dirname,'sports-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 toolbar=new WebContentsView({webPreferences:{preload:path.join(__dirname,'player-tools.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
 const view=player,contents=view.webContents;view.setBackgroundColor('#000000');playerHost=new PlayerHost(main,view,toolbar,{bottom:true});
 guard='window.__zeroTv=false;window.__zeroBlockAds=true;window.__zeroGain=1;'+fs.readFileSync(path.join(__dirname,'assets/player-guard.js'),'utf8');installPlayerScripts(contents);
 qrWorker=new Worker(path.join(__dirname,'qr-worker.cjs'));qrWorker.on('message',confirmed=>{scanning=false;if(confirmed&&!contents.isDestroyed())for(const frame of contents.mainFrame.framesInSubtree)frame.executeJavaScript('if(window.__zeroDismissQrAd)window.__zeroDismissQrAd();').catch(()=>{});});qrWorker.on('error',()=>{scanning=false;});scanTimer=setInterval(scanAd,3500);
 const stopAdNavigation=(event,url)=>{try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||core.blocked(u.hostname))event.preventDefault();}catch{event.preventDefault();}};contents.on('will-navigate',stopAdNavigation);contents.on('will-redirect',stopAdNavigation);
 toolbar.webContents.setWindowOpenHandler(()=>({action:'deny'}));toolbar.webContents.on('will-navigate',event=>event.preventDefault());await toolbar.webContents.loadFile(path.join(__dirname,'ui/player-tools.html'));
 toolbar.webContents.send('sports-mode',{sources:event.sources.map(s=>s.label),index});const update=text=>{if(player===view&&!toolbar.webContents.isDestroyed())toolbar.webContents.send('player-title',event.title+' · '+text);};update('Loading player…');
 contents.setWindowOpenHandler(()=>({action:'deny'}));
 contents.on('did-finish-load',()=>update(event.source.label));contents.on('did-fail-load',(_e,code)=>{if(code!==-3)update('Player unavailable · Retry or choose another source');});contents.on('render-process-gone',()=>update('Player stopped · Retry'));
 contents.on('before-input-event',async(e,input)=>{if(input.type!=='keyDown'||input.isAutoRepeat)return;playerHost?.activity();if(input.key==='F11'){e.preventDefault();await playerHost.toggleFullscreen();}if(input.key==='Escape'||input.key==='BrowserBack'){e.preventDefault();let handled=false;try{handled=await contents.executeJavaScript('window.__zeroDismissMenus ? window.__zeroDismissMenus() : false');}catch{}if(player===view&&!handled)closePlayer();}});
 main.setTitle(event.title+' — Live Sports — ZeroPlay');try{if(event.source.embed.url)await contents.loadURL(event.source.embed.url);else {const token=require('node:crypto').randomBytes(24).toString('hex');const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><base href="'+event.base+'/"><style>html,body{margin:0;height:100%;background:black}iframe{width:100%;height:100%;border:0}</style>'+event.source.embed.html;sportsHtmlServer=require('node:http').createServer((req,res)=>{if(req.url!=='/'+token){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(html);});await new Promise(resolve=>sportsHtmlServer.listen(0,'127.0.0.1',resolve));sportsHtmlServer.unref();await contents.loadURL('http://127.0.0.1:'+sportsHtmlServer.address().port+'/'+token);}contents.focus();}catch{update('Player unavailable · Retry or choose another source');}
}
async function openOffline(job,filePath){
 const resolved=path.resolve(filePath);if(!fs.existsSync(resolved))throw Error('Downloaded video is missing.');closePlayer();
 const title=job?.item?.title||job?.title||path.basename(resolved),root=job?.dir&&fs.existsSync(job.dir)?job.dir:path.dirname(resolved);offlineSelection={title,file:resolved,subtitles:offlineMedia.findTracks(resolved,root)};
 const isolated=session.fromPartition('offline-'+require('node:crypto').randomUUID(),{cache:false});isolated.webRequest.onBeforeRequest((details,callback)=>{let allowed=false;try{allowed=['file:','data:','blob:'].includes(new URL(details.url).protocol);}catch{}callback({cancel:!allowed});});isolated.setPermissionRequestHandler((contents,permission,callback)=>callback(permission==='fullscreen'&&contents===player?.webContents));isolated.setPermissionCheckHandler((contents,permission)=>permission==='fullscreen'&&contents===player?.webContents);
 player=new WebContentsView({webPreferences:{session:isolated,preload:path.join(__dirname,'offline-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});toolbar=null;player.setBackgroundColor('#000000');const view=player,contents=view.webContents;playerHost=new OfflineHost(main,view);contents.setWindowOpenHandler(()=>({action:'deny'}));contents.on('will-navigate',(event,url)=>{if(url!==offlineURL)event.preventDefault();});contents.on('render-process-gone',()=>{if(player===view)closePlayer();});contents.on('before-input-event',async(event,input)=>{if(input.type!=='keyDown'||input.isAutoRepeat||player!==view)return;if(input.key==='F11'){event.preventDefault();await playerHost.toggleFullscreen();}else if(input.key==='Escape'||input.key==='BrowserBack'){event.preventDefault();closePlayer();}});main.setTitle(title+' — Offline — ZeroPlay');try{await contents.loadFile(path.join(__dirname,'ui/offline-player.html'));contents.focus();}catch(error){if(player===view)closePlayer();throw error;}
}
function offlineTrusted(event){if(event.sender!==player?.webContents||event.senderFrame?.url!==offlineURL||!offlineSelection)throw Error('Untrusted offline control');}
function liveTrusted(event){if(event.sender!==player?.webContents||event.senderFrame?.url!==liveURL||!liveSelection)throw Error('Untrusted live control');}
function selectedLive(index){if(liveSelection?.channel.offline||liveSelection?.channel.vod){if(index!==0)throw Error('Invalid download');return {...liveSelection.channel,clearKeys:{}};}if(!Number.isSafeInteger(index)||index<0)throw Error('Invalid channel');const channel=playlistStore.select(liveSelection.section,index);liveSelection.index=index;liveSelection.channel=channel;return {name:channel.name,url:channel.url,mime:channel.mime,clearKeys:channel.drmType?playlists.clearKeys(channel.drmKey):{}};}
async function openLive(section,index,offline){
  const channel=offline||playlistStore.select(section,index);closePlayer();liveSelection={section,index,channel};
  const partition='live-'+Date.now();const liveSession=session.fromPartition(partition);
  if(channel.offline)liveSession.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!details.url.startsWith('file:')&&!details.url.startsWith('http://127.0.0.1:')}));
  liveSession.setPermissionRequestHandler((c,p,callback)=>callback(['fullscreen','mediaKeySystem'].includes(p)&&c===player?.webContents&&c.getURL()===liveURL));
  liveSession.setPermissionCheckHandler((c,p)=>['fullscreen','mediaKeySystem'].includes(p)&&c===player?.webContents&&c.getURL()===liveURL);
  // Only the isolated local live player receives playlist stream headers and CORS responses.
  liveSession.webRequest.onBeforeSendHeaders({urls:['http://*/*','https://*/*']},(details,callback)=>{const h=details.requestHeaders;for(const [name,value]of Object.entries(liveSelection?.channel.headers||{})){for(const old of Object.keys(h))if(old.toLowerCase()===name.toLowerCase())delete h[old];h[name]=value;}callback({requestHeaders:h});});
  liveSession.webRequest.onHeadersReceived({urls:['http://*/*','https://*/*']},(details,callback)=>{const h=details.responseHeaders||{};for(const name of Object.keys(h))if(name.toLowerCase().startsWith('access-control-'))delete h[name];h['Access-Control-Allow-Origin']=['*'];h['Access-Control-Allow-Headers']=['*'];h['Access-Control-Allow-Methods']=['GET,HEAD,OPTIONS'];callback({responseHeaders:h});});
  player=new WebContentsView({webPreferences:{partition,preload:path.join(__dirname,'live-preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  toolbar=new WebContentsView({webPreferences:{preload:path.join(__dirname,'player-tools.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  const view=player;playerHost=new PlayerHost(main,view,toolbar,{toolbar:false});view.setBackgroundColor('#000');toolbar.setBackgroundColor('#101621');
  for(const contents of [view.webContents,toolbar.webContents]){contents.setWindowOpenHandler(()=>({action:'deny'}));contents.on('will-navigate',event=>event.preventDefault());}
  view.webContents.on('render-process-gone',()=>{if(player===view)closePlayer();});
  await toolbar.webContents.loadFile(path.join(__dirname,'ui/player-tools.html'));toolbar.webContents.send('player-title',channel.name);main.setTitle(channel.name+' — ZeroPlay Live');
  try{await view.webContents.loadFile(path.join(__dirname,'ui/live-player.html'));view.webContents.focus();}catch(error){if(player===view)closePlayer();throw error;}
}
app.whenReady().then(async()=>{
  app.setAppUserModelId('com.zerostreams.windows');Menu.setApplicationMenu(null);
  file=path.join(app.getPath('userData'),smoke?'smoke-state.json':'library.json');state=defaults();
  try{const saved=JSON.parse(fs.readFileSync(file,'utf8'));state={...state,...saved,settings:{...state.settings,...saved.settings}};}catch{}
  if(!state.settings.vidstuckDefault269Migrated){
    state.settings.source='vidstuck';
    state.settings.autoBestSource=false;
    state.settings.autoSourceRecovery=false;
    state.settings.vidstuckDefault269Migrated=true;
    state.sourceHealth={};
  }
  if(!state.settings.providerRegionDefaultUS2258){
    // 2.2.5.8: previous releases seeded PH even when nobody selected a country.
    // Move that old default to US once; preserve any other explicit region choice.
    if(!state.settings.region||state.settings.region==='PH')state.settings.region='US';
    state.settings.providerRegionDefaultUS2258=true;
  }
  if(!state.settings.discoveryVODPreset2258){
    const preferred=['tonight','hidden','trending','top10','thrillers','recent','different','classics','providers','now'];
    const base=Array.isArray(state.settings.homePanels)?state.settings.homePanels:[];
    state.settings.homePanels=[...new Set([...base,...preferred])];
    state.settings.discoveryVODPreset2258=true;
  }
  state.settings.homePanelOrder=normalizeHomePanelOrder(state.settings.homePanelOrder);if(!state.settings.autoSourceRecoveryDefaultOff22){state.settings.autoSourceRecovery=false;state.settings.autoSourceRecoveryDefaultOff22=true;}if(!state.settings.trailerDelay175){if(state.settings.previewDelay===900)state.settings.previewDelay=2000;state.settings.trailerDelay175=true;}
  for(const name of ['favorites','planned','history','searches'])if(!Array.isArray(state[name]))state[name]=[];
  state.history=state.history.slice(0,100);state.searches=state.searches.slice(0,30);
  for(const name of ['positions','collections'])if(!state[name]||typeof state[name]!=='object'||Array.isArray(state[name]))state[name]={};
  state.settings.source=sources.source(state.settings.source).id;
  rawcast=new RawCast(rawcastKey,fetch,usage=>{state.rawcastUsage=usage;persist();if(main&&!main.isDestroyed())main.webContents.send('downloads-updated');});rawcast.usage=state.rawcastUsage||null;
  torrentSearchSettings=new (require('./tsp-search.cjs').TspSearchProvider)(torrentSearchSettingsConfig);
  downloads=new (require('./torrent-downloads.cjs').TorrentDownloads)(path.join(dataRoot,'downloads'),()=>{if(main&&!main.isDestroyed())main.webContents.send('downloads-updated');},()=>state.settings.torrentSearchSettings||{});
  ipcMain.handle('downloads',event=>{trusted(event);return {jobs:downloads.list(),folder:state.settings.downloadFolder||path.join(app.getPath('downloads'),'ZeroPlay')};});
  ipcMain.handle('torrentSearchSettings',async(event,action,value)=>{trusted(event);if(action==='save'){const url=require('./tsp-search.cjs').server(value.url);if(value.key){if(!/^[A-Za-z0-9_.-]{8,512}$/.test(value.key)||!safeStorage.isEncryptionAvailable())throw Error('Check the API key and secure storage.');state.torrentSearchSettingsKey=safeStorage.encryptString(value.key).toString('base64');}state.settings.torrentSearchSettings={url,enabled:value.enabled!==false,quality:String(value.quality||'Auto'),codec:String(value.codec||'Auto'),maxActive:Math.max(1,Math.min(2,Number(value.maxActive)||2)),minSeeds:Math.max(1,Math.min(1000,Number(value.minSeeds)||3)),minHealth:Math.max(0,Math.min(100,Number.isFinite(Number(value.minHealth))?Number(value.minHealth):60))};persist();torrentSearchSettings.clear();return snapshot().torrentSearchSettings;}if(action==='test')return torrentSearchSettings.test();throw Error('Unsupported TspSearchProvider action');});
  ipcMain.handle('torrent-search',async(event,item,episode,fresh)=>{trusted(event);const originalTitle=String(item?.originalTitle||'');item={...core.cleanItem(item),originalTitle};return torrentSearchSettings.search(item,episode||{},fresh===true);});
  ipcMain.handle('download-folder',async(event)=>{trusted(event);const result=await dialog.showOpenDialog(main,{properties:['openDirectory','createDirectory']});if(!result.canceled){state.settings.downloadFolder=result.filePaths[0];persist();}return state.settings.downloadFolder||path.join(app.getPath('downloads'),'ZeroPlay');});
  ipcMain.handle('rawcast',async(event,action,value)=>{trusted(event);if(action==='save'){if(typeof value!=='string'||!/^rc_live_[A-Za-z0-9_-]{20,200}$/.test(value))throw Error('Enter a valid RawCast API key.');if(!safeStorage.isEncryptionAvailable())throw Error('Windows secure key storage is unavailable.');state.rawcastKey=safeStorage.encryptString(value).toString('base64');rawcast.clear();delete state.rawcastUsage;persist();return snapshot().rawcast;}if(action==='remove'){delete state.rawcastKey;rawcast.clear();delete state.rawcastUsage;persist();return snapshot().rawcast;}if(state.settings.rawcastPlayback!==true)throw Error('Enable RawCast in Settings first.');if(action==='test')return rawcast.test();if(action==='usage')return rawcast.refreshUsage();throw Error('Unsupported RawCast action');});
  ipcMain.handle('download-add',async(event,item,episode,options={})=>{trusted(event);item=core.cleanItem(item);const torrent=await torrentSearchSettings.torrent(String(options.resultId));const result=torrentSearchSettings.selected.get(String(options.resultId));const id=await downloads.add(item,episode||{},state.settings.downloadFolder||path.join(app.getPath('downloads'),'ZeroPlay'),result,torrent);return {available:true,id};});
  ipcMain.handle('download-action',async(event,id,action,value)=>{trusted(event);if(action==='external'){const file=await downloads.action(String(id),'open',value);const failure=await shell.openPath(file);if(failure)throw Error(failure);return true;}const result=await downloads.action(String(id),action,value);if(action==='open'){const job=downloads.jobs.find(j=>j.id===String(id));await openOffline(job,result);}return true;});
  app.on('before-quit',()=>downloads.close());
  const playerSession=session.fromPartition('persist:player');
  playerSession.setPermissionRequestHandler((contents,permission,callback)=>callback(permission==='fullscreen'&&contents===player?.webContents));playerSession.setPermissionCheckHandler((contents,permission)=>permission==='fullscreen'&&contents===player?.webContents);
  playerSession.webRequest.onBeforeRequest((details,callback)=>{let cancel=false;try{cancel=core.blocked(new URL(details.url).hostname);}catch{}callback({cancel});});
  playerSession.on('will-download',event=>event.preventDefault());
  playlistStore=playlists.createStore(path.join(dataRoot,smoke?'smoke-playlists':'playlists'),smoke?async()=>new Response('#EXTM3U\n#EXTINF:-1 group-title="Sports",Live smoke channel\nhttps://example.com/zero-smoke.m3u8'):fetch);
  sportsStore=sportsModule.createStore(path.join(dataRoot,'sports-catalogue.json'));
  ipcMain.handle('sports',async(event,force)=>{trusted(event);const snapshot=await sportsStore.get(force===true);return {...snapshot,categories:snapshot.categories.map(c=>({...c,events:c.events.map(e=>({...e,sources:e.sources.map(s=>({label:s.label}))}))}))};});
  ipcMain.on('player-tools-activity',event=>{if(event.sender===toolbar?.webContents)playerHost?.activity();});
  ipcMain.on('sports-activity',event=>{if(sportsSelection&&event.sender===player?.webContents)playerHost?.activity();});
  ipcMain.handle('sports-play',(event,id,index)=>{trusted(event);return openSports(id,index);});
  ipcMain.handle('playlist',async(event,section,force)=>{trusted(event);const snapshot=await playlistStore.get(section,force===true);return {...snapshot,channels:snapshot.channels.map((c,index)=>({index,name:c.name,group:c.group,logo:c.logo,streamStatus:c.streamStatus||'unverified',favorite:(state.liveFavorites||[]).includes(channelKey(section,c))}))};});
  ipcMain.handle('live-play',async(event,section,index)=>{trusted(event);if(section==='LiveTV2')throw Error('This Live PPV source is no longer available.');await openLive(section,index);return true;});
  ipcMain.handle('channel-favorite',(event,section,index)=>{trusted(event);const id=channelKey(section,playlistStore.select(section,index));const saved=new Set(state.liveFavorites||[]);if(!saved.add(id)|| (state.liveFavorites||[]).includes(id))saved.delete(id);state.liveFavorites=[...saved];persist();return saved.has(id);});
  ipcMain.on('live-progress',(event,data)=>{try{liveTrusted(event);}catch{return;}if(!liveSelection?.channel.vod||!current||Date.now()-lastProgress<2500)return;const position=core.progress({...data,id:current.id,type:current.type,...liveSelection.channel.rawcastEpisode},current);if(position){lastProgress=Date.now();core.record(state,current,position);persist();}});
  ipcMain.handle('offline-context',event=>{offlineTrusted(event);return {title:offlineSelection.title,url:pathToFileURL(offlineSelection.file).href,subtitles:offlineSelection.subtitles};});
  ipcMain.handle('offline-subtitle',async event=>{offlineTrusted(event);const result=await dialog.showOpenDialog(main,{properties:['openFile'],filters:[{name:'Subtitle files',extensions:['srt','vtt','ass','ssa']}]});if(result.canceled||!result.filePaths[0])return null;return offlineMedia.readTrack(result.filePaths[0]);});
  ipcMain.handle('offline-close',event=>{offlineTrusted(event);closePlayer();return true;});
  ipcMain.handle('offline-fullscreen',event=>{offlineTrusted(event);return playerHost.toggleFullscreen();});
  ipcMain.handle('live-context',event=>{liveTrusted(event);return {offline:!!liveSelection.channel.offline,vod:!!liveSelection.channel.vod,index:liveSelection.index,names:liveSelection.channel.offline||liveSelection.channel.vod?[liveSelection.channel.name]:playlistStore.get?Array.from({length:3000},(_,i)=>{try{return playlistStore.select(liveSelection.section,i).name;}catch{return null;}}).filter(Boolean):[]};});
  ipcMain.handle('live-select',(event,index)=>{liveTrusted(event);return selectedLive(index);});
  ipcMain.handle('live-close',event=>{liveTrusted(event);closePlayer();return true;});
  ipcMain.handle('live-fullscreen',event=>{liveTrusted(event);return playerHost.toggleFullscreen();});
  const surprises=require('./discovery.cjs').createSurprise(api,core.item);
  ipcMain.handle('surprise',event=>{trusted(event);return surprises();});
  ipcMain.handle('api',(event,route,params)=>{trusted(event);return api(route,params);});
  ipcMain.handle('player-close',async event=>{if(event.sender!==toolbar?.webContents||event.senderFrame?.url!==toolsURL)throw Error('Untrusted player control');const view=player;let handled=false;try{handled=await view.webContents.executeJavaScript('window.__zeroDismissMenus ? window.__zeroDismissMenus() : false');}catch{}if(player===view&&!handled)closePlayer();return true;});
  ipcMain.handle('sports-control',(event,action,index)=>{if(event.sender!==toolbar?.webContents||event.senderFrame?.url!==toolsURL||!sportsSelection)throw Error('Untrusted sports control');if(action==='retry'||action==='source')return openSports(sportsSelection.id,action==='source'?index:sportsSelection.index);throw Error('Unsupported sports control');});
  ipcMain.handle('player-fullscreen',event=>{if(event.sender!==toolbar?.webContents||event.senderFrame?.url!==toolsURL)throw Error('Untrusted player control');return playerHost.toggleFullscreen();});
  ipcMain.handle('player-mini',event=>{if(event.sender!==toolbar?.webContents&&event.sender!==main?.webContents)throw Error('Untrusted player control');return toggleMiniPlayer();});
  ipcMain.handle('player-control',async(event,action)=>{if(event.sender!==toolbar?.webContents&&event.sender!==main?.webContents)throw Error('Untrusted player control');if(!player||player.webContents.isDestroyed())return false;const scripts={play:'window.__zeroTogglePlayback&&window.__zeroTogglePlayback()',back10:'window.__zeroSeekBy&&window.__zeroSeekBy(-10)',forward10:'window.__zeroSeekBy&&window.__zeroSeekBy(10)',mute:'window.__zeroToggleMute&&window.__zeroToggleMute()',intro:'window.__zeroSeekBy&&window.__zeroSeekBy('+(state.settings.skipIntroSeconds||90)+')',recap:'window.__zeroSeekBy&&window.__zeroSeekBy('+(state.settings.skipRecapSeconds||45)+')'};if(!scripts[action])throw Error('Unsupported player action');return player.webContents.executeJavaScript(scripts[action]).catch(()=>false);});
  ipcMain.handle('player-diagnostics',async event=>{if(event.sender!==toolbar?.webContents&&event.sender!==main?.webContents)throw Error('Untrusted player control');if(!player||player.webContents.isDestroyed())return null;const data=await player.webContents.executeJavaScript('window.__zeroPlayerDiagnostics?window.__zeroPlayerDiagnostics():{}').catch(()=>({}));return {...data,source:currentPlaybackSource,health:sourceHealth(currentPlaybackSource)};});
  ipcMain.handle('state',event=>{trusted(event);return snapshot();});
  ipcMain.handle('external',(event,url)=>{trusted(event);const u=new URL(url);if(u.protocol!=='https:'||!['www.youtube.com','www.themoviedb.org','rawcast.space','tspsearch.dev'].includes(u.hostname))throw Error('Unsupported link');return shell.openExternal(u.href);});
  ipcMain.handle('play',async(event,value,ep,source)=>{trusted(event);await openPlayer(value,ep,null,false,source);return true;});
  ipcMain.handle('change',(event,action,value)=>{
    trusted(event);
    if(['favorites','planned'].includes(action)){value=core.cleanItem(value);const exists=state[action].some(row=>core.key(row)===core.key(value));state[action]=exists?state[action].filter(row=>core.key(row)!==core.key(value)):[value,...state[action]].slice(0,300);}
    else if(action==='search'){const query=String(value||'').trim().slice(0,200);if(query)state.searches=[query,...state.searches.filter(x=>x.toLowerCase()!==query.toLowerCase())].slice(0,30);}
    else if(action==='clear-searches')state.searches=[];
    else if(action==='remove-search')state.searches=state.searches.filter(x=>x!==String(value));
    else if(action==='clear-history'){state.history=[];state.positions={};}
    else if(action==='not-interested'){const id=String(value||'');state.notInterested=state.notInterested||[];state.notInterested=state.notInterested.includes(id)?state.notInterested.filter(x=>x!==id):[id,...state.notInterested].slice(0,500);}
    else if(action==='mark-watched'){const id=String(value?.key||'');if(!/^(movie|tv):[1-9]\d*$/.test(id))throw Error('Invalid title');if(value?.watched===false)delete state.positions[id];else state.positions[id]={...(state.positions[id]||{}),percent:100,timestamp:1,duration:1,at:Date.now()};}
    else if(action==='profile-add'){profileAdd(value);}
    else if(action==='profile-switch'){profileSwitch(value);}
    else if(action==='profile-remove'){profileRemove(value);}
    else if(action==='remove-history')state.history=state.history.filter(row=>row.historyKey!==String(value));
    else if(action==='collection'){
      const name=String(value?.name||'').trim().slice(0,60);if(!name||['__proto__','constructor','prototype'].includes(name))throw Error('Invalid collection name');
      const title=core.cleanItem(value.item),rows=state.collections[name]||[];if(!Array.isArray(rows))throw Error('Invalid collection');state.collections[name]=rows.some(row=>core.key(row)===core.key(title))?rows.filter(row=>core.key(row)!==core.key(title)):[title,...rows].slice(0,300);
    }else if(action==='collection-rename'){
      state.collections=watchlistModel.rename(state.collections||{},value?.from,value?.to);
    }else if(action==='collection-delete'){
      state.collections=watchlistModel.remove(state.collections||{},value?.name);
    }else if(action==='settings'){
      if(!value||!['PH','US','GB','CA','AU','IN','JP'].includes(value.region)||![1,1.5,2].includes(Number(value.gain)))throw Error('Invalid settings');if(!Object.hasOwn(themes,value.theme)||!sources.sources.some(s=>s.id===value.source))throw Error('Invalid appearance or playback source');state.settings={...state.settings,uiLayout:['youtube','google','flix','classic'].includes(value.uiLayout)?value.uiLayout:'youtube',uiAnimations:value.uiAnimations!==false,focusInfo:value.focusInfo!==false,focusTrailer:value.focusTrailer!==false,homepageTrailer:value.homepageTrailer!==false,previewDelay:Math.max(500,Math.min(3000,Number(value.previewDelay)||2000)),showLivePpv:value.showLivePpv===true,rawcastPlayback:value.rawcastPlayback===true,region:value.region,gain:Number(value.gain),theme:value.theme,source:value.source==='rawcast'&&value.rawcastPlayback!==true?'vidstuck':value.source,carouselSource:'streaming',homePanels:Array.isArray(value.homePanels)?homePanelIds.filter(id=>value.homePanels.includes(id)):(state.settings.homePanels||homePanelIds.slice(0,16)),homePanelOrder:normalizeHomePanelOrder(Array.isArray(value.homePanelOrder)?value.homePanelOrder:state.settings.homePanelOrder),performanceMode:value.performanceMode===true,artQuality:['auto','high','balanced','saver'].includes(value.artQuality)?value.artQuality:'auto',autoSourceRecovery:value.autoSourceRecovery===true,autoBestSource:value.autoBestSource!==false,autoplayNext:value.autoplayNext!==false,skipIntroSeconds:Math.max(0,Math.min(600,Number(value.skipIntroSeconds)||0)),skipRecapSeconds:Math.max(0,Math.min(600,Number(value.skipRecapSeconds)||0))};
      if(value.key===null)state.customKey='';else if(value.key){if(!/^[a-f\d]{32}$/i.test(value.key))throw Error('Enter a valid TMDB v3 API key');if(!safeStorage.isEncryptionAvailable())throw Error('Windows credential encryption unavailable');state.customKey=safeStorage.encryptString(value.key).toString('base64');}
    }else if(action==='reset'){state=defaults();try{fs.rmSync(path.join(app.getPath('userData'),'updater.json'),{force:true});}catch{}rawcast?.clear?.();torrentSearchSettings?.clear?.();}
    else throw Error('Unsupported library action');
    persist();return snapshot();
  });
  ipcMain.on('embedded-player-exit',event=>{if(event.sender===player?.webContents&&event.senderFrame===player.webContents.mainFrame&&playerOrigin(event.senderFrame.url))closePlayer();});
  ipcMain.on('progress',(event,data)=>{
    if(event.sender!==player?.webContents||!playerOrigin(event.senderFrame?.url)||!current||Date.now()-lastProgress<2500)return;
    const position=core.progress(sources.normalize(data),current);if(!position)return;lastProgress=Date.now();
    if(Number(position.timestamp)>=8){
      const verified=currentPlaybackSource+':'+core.key(current)+':'+(position.season||'')+':'+(position.episode||'');
      if(lastVerifiedPlaybackKey!==verified){
        lastVerifiedPlaybackKey=verified;
        recordSource(currentPlaybackSource,'progress');
      }
    }
    core.record(state,current,position);persist();
  });
  const uiHost=await require('./ui-server.cjs').serve(__dirname);uiServer=uiHost.server;uiURL=uiHost.url;
  main=new BrowserWindow({width:1440,height:920,minWidth:900,minHeight:620,title:'ZeroPlay',backgroundColor:'#090a10',icon:path.join(__dirname,'assets/zeroplay-app-icon.png'),show:false,autoHideMenuBar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  main.webContents.session.webRequest.onBeforeSendHeaders({urls:['https://www.youtube-nocookie.com/*','https://www.youtube.com/*']},(details,callback)=>callback({requestHeaders:{...details.requestHeaders,Referer:new URL(uiURL).origin+'/'}}));
  main.webContents.setWindowOpenHandler(()=>({action:'deny'}));main.webContents.on('will-navigate',event=>event.preventDefault());main.webContents.on('will-attach-webview',event=>event.preventDefault());
  main.once('ready-to-show',()=>{versions.confirmCurrent(app.getVersion());main.show();if(sportsCacheFailures.length&&!smoke)dialog.showMessageBox(main,{type:'warning',title:'Old Live Sports cache',message:'Some retired sports cache files could not be removed. Keep Microsoft Defender enabled and remove or quarantine any detected item in Protection History. The new sports player uses a memory-only browser session.'});});main.on('closed',closePlayer);await main.loadURL(uiURL);
  if(process.argv.includes('--ui-smoke-test')){
    try{
      const result=await main.webContents.executeJavaScript(
        'window.zero.state().then(data=>({version:data.version,rail:!!document.querySelector(\'[data-nav="Home"]\'),status:!!document.querySelector(\'#status\')}))');
      if(!(/^2\.2\.7\.2$/.test(result.version)||/^2\.2\.7\.4$/.test(result.version)||/^2\.2\.7\.5$/.test(result.version)||/^2\.2\.7\.6$/.test(result.version)||/^2\.2\.7\.7$/.test(result.version)||/^2\.2\.7\.8$/.test(result.version))||!result.rail||!result.status)
        throw Error('Desktop interface did not initialize: '+JSON.stringify(result));
      // Verify the real renderer, computed visibility, and all layout styles without writing user preferences.
      const visibility=await main.webContents.executeJavaScript(`(async()=>{
        const deadline=Date.now()+10000;
        while(typeof state==='undefined'||!state?.settings){if(Date.now()>deadline)throw Error('Settings not loaded');await new Promise(r=>setTimeout(r,50));}
        const original=state.settings;
        const results=[];
        try{
          for(const layout of ['youtube','google','flix','classic']){
            for(const enabled of [false,true]){
              state.settings={...original,uiLayout:layout,showLivePpv:enabled};applyTheme();
              const tab=document.querySelector('[data-nav="LiveTV"]');
              const live=document.querySelector('[data-nav="IPTV"]');
              const sports=document.querySelector('[data-nav="Live Sports"]');
              const visible=node=>!!node&&getComputedStyle(node).display!=='none'&&node.getClientRects().length>0;
              if(!tab||visible(tab)!==enabled||tab.hidden===enabled||!visible(live)||!visible(sports))
                throw Error('Live PPV visibility mismatch: '+layout+' enabled='+enabled);
              results.push({layout,enabled});
            }
          }
        }finally{state.settings=original;applyTheme();}
        return results;
      })()`);
      console.log('ZERO_WINDOWS_PPV_VISIBILITY_PASS '+JSON.stringify(visibility));
      console.log('ZERO_WINDOWS_UI_SMOKE_PASS '+JSON.stringify(result));
      app.exit(0);
    }catch(error){console.error('ZERO_WINDOWS_UI_SMOKE_FAIL',error);app.exit(2);}
    return;
  }
  if(smoke){try{await main.webContents.executeJavaScript(`new Promise((resolve,reject)=>{const deadline=Date.now()+30000;const check=()=>{const cards=[...document.querySelectorAll('.cards .card:not(.landscape)')];if(cards.length){const sizes=cards.map(c=>({width:c.getBoundingClientRect().width,height:c.querySelector('img,.poster-empty').getBoundingClientRect().height}));const layout=document.documentElement.dataset.layout,expected=layout==='classic'?160:layout==='flix'?200:layout==='google'?280:260,ratio=(layout==='classic'||layout==='flix')?1.5:9/16;if(sizes.some(s=>Math.abs(s.width-expected)>1||Math.abs(s.height-s.width*ratio)>1))reject(Error('Nonuniform poster geometry: '+JSON.stringify(sizes)));else resolve(true);}else if(Date.now()>deadline)reject(Error('No posters rendered for geometry validation'));else setTimeout(check,200);};check();})`);const result=await main.webContents.executeJavaScript("({bridge:typeof window.zero?.api,brand:document.querySelector('.brand')?.textContent,tabs:Array.from(document.querySelectorAll('[data-nav]')).map(x=>x.dataset.nav)})");if(result.bridge!=='function'||!result.brand.includes('ZERO')||result.tabs.includes('Live')||result.tabs.includes('Manga'))throw Error('Desktop UI smoke failed');fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/desktop-preview.png',(await main.webContents.capturePage()).toPNG());for(const layout of ['youtube','google','flix','classic']){await main.webContents.executeJavaScript("(async()=>{await change('settings',{...state.settings,uiLayout:'"+layout+"'});await navigate('Home',true);window.zeroLayouts.expand(false);})()");await main.webContents.executeJavaScript("Promise.race([document.querySelector('#hero .hero-art')?.decode().catch(()=>{}),new Promise(r=>setTimeout(r,8000))])");await new Promise(r=>setTimeout(r,700));fs.writeFileSync('dist/desktop-layout-'+layout+'.png',(await main.webContents.capturePage()).toPNG());}await main.webContents.executeJavaScript("(async()=>{await change('settings',{...state.settings,uiLayout:'youtube'});await navigate('Home',true);})()");for(const [section,name] of [['Categories','categories'],['Live Sports','sports']]){await main.webContents.executeJavaScript("document.querySelector('[data-nav=\""+section+"\"]').click()");await new Promise(r=>setTimeout(r,8000));fs.writeFileSync('dist/desktop-'+name+'.png',(await main.webContents.capturePage()).toPNG());}await main.webContents.executeJavaScript("document.querySelector('[data-action=\"settings\"]').click()");await new Promise(r=>setTimeout(r,500));fs.writeFileSync('dist/desktop-settings.png',(await main.webContents.capturePage()).toPNG());await main.webContents.executeJavaScript("document.querySelector('#home-panels').scrollIntoView({block:'center'})");await new Promise(r=>setTimeout(r,200));fs.writeFileSync('dist/desktop-home-panels.png',(await main.webContents.capturePage()).toPNG());await main.webContents.executeJavaScript("document.querySelector('[data-action=\"close-settings\"]').click();document.querySelector('[data-nav=\"Home\"]').click()");await new Promise(r=>setTimeout(r,1500));await main.webContents.executeJavaScript("document.querySelector('#query').value='preserved draft'");
await openPlayer({id:299534,type:'movie',title:'Fullscreen test'},undefined,path.join(__dirname,'test/fullscreen.html'));
if(BrowserWindow.getAllWindows().length!==1)throw Error('Playback created another window');
await player.webContents.executeJavaScript("document.querySelector('#go').click()",true);
for(let i=0;i<30&&!main.isFullScreen();i++)await new Promise(r=>setTimeout(r,100));
if(!main.isFullScreen()||!playerHost.htmlFullscreen)throw Error('Player HTML fullscreen did not fill the app window');
await playerHost.exitFullscreen();await new Promise(r=>setTimeout(r,300));
if(main.isFullScreen()||!player)throw Error('Fullscreen exit should retain playback');
await toolbar.webContents.executeJavaScript("document.querySelector('#back').click()");for(let i=0;i<30&&player;i++)await new Promise(r=>setTimeout(r,100));if(player)throw Error('Player toolbar Back did not return to browsing');if(await main.webContents.executeJavaScript("document.querySelector('#query').value")!=='preserved draft')throw Error('Browsing state lost after playback');
await playlistStore.get('LiveTV',true);await openLive('LiveTV',0);
for(let i=0;i<40;i++){const title=await player.webContents.executeJavaScript("document.querySelector('#title').textContent");if(title==='Live smoke channel')break;await new Promise(r=>setTimeout(r,100));}
if(await player.webContents.executeJavaScript("document.querySelector('#title').textContent")!=='Live smoke channel')throw Error('Live player did not receive its selected channel');
if(BrowserWindow.getAllWindows().length!==1)throw Error('Live playback opened another window');
await player.webContents.executeJavaScript("document.querySelector('#full').click()");for(let i=0;i<30&&!main.isFullScreen();i++)await new Promise(r=>setTimeout(r,100));if(!main.isFullScreen())throw Error('Live fullscreen failed');
await player.webContents.executeJavaScript("document.querySelector('#back').click()");for(let i=0;i<30&&player;i++)await new Promise(r=>setTimeout(r,100));if(player||main.isFullScreen())throw Error('Live Back did not restore browsing');
const fixture=await require('./scripts/live-playback-fixture.cjs').createFixture();
try{
  playlistStore=playlists.createStore(path.join(dataRoot,'media-smoke-'+Date.now()),async()=>new Response(fixture.body));await playlistStore.get('LiveTV',true);
  for(let index=0;index<3;index++){
    await openLive('LiveTV',index);
    await player.webContents.executeJavaScript("window.__zeroPlaybackError=0;player?.addEventListener('error',e=>window.__zeroPlaybackError=e.detail.code)");
    let playing=false,last;
    for(let i=0;i<120;i++){await new Promise(r=>setTimeout(r,200));last=await player.webContents.executeJavaScript("({time:video.currentTime,ready:video.readyState,error:video.error?.code||window.__zeroPlaybackError,status:document.querySelector('#status').textContent})");if(last.time>1.5&&last.ready>=2){playing=true;break;}if(last.error)break;}
    if(!playing)throw Error('Real media playback failed for fixture '+index+': '+JSON.stringify(last));
    if(await player.webContents.executeJavaScript("document.querySelector('#status').textContent.includes('unavailable')"))throw Error('Working playback incorrectly reported unavailable');
    const audio=await player.webContents.executeJavaScript("({tracks:player.getAudioTracks().length,disabled:document.querySelector('#audio').disabled})");if(audio.tracks<1||audio.disabled)throw Error('Audio track selector missing');
    await player.webContents.executeJavaScript("document.querySelector('#audio').dispatchEvent(new Event('change'))");
    console.log('Decoded video/audio advanced for fixture',index,'with audio-track selection');closePlayer();
  }
  const sportsData={success:true,streams:[{category:'Football',streams:[{id:'fixture',name:'Sports fixture',source_tag:'Main fixture',iframe:fixture.base+'/sports',substreams:[{source_tag:'Alternate fixture',iframe:'<iframe src="'+fixture.base+'/sports" allow="autoplay; fullscreen" allowfullscreen></iframe>'}]}]}]};
  sportsStore=sportsModule.createStore(path.join(dataRoot,'sports-smoke-'+Date.now()+'.json'),async url=>new Response(JSON.stringify(url.endsWith('/ping')?{success:true,domains:[]}:sportsData)));await sportsStore.get(true);
  for(let index=0;index<2;index++){await openSports('fixture',index);if(sportsSession.isPersistent())throw Error('Sports browser session must be memory-only');if(playerHost.bottom!==true)throw Error('Sports controls must be a bottom overlay');let decoded=false;for(let attempt=0;attempt<100&&!decoded;attempt++){for(const frame of player.webContents.mainFrame.framesInSubtree){const result=await frame.executeJavaScript("({time:document.querySelector('video')?.currentTime||0,ad:document.getElementById('provider-ad')?.style.display,guard:typeof window.__zeroBlockAds,integration:localStorage.getItem('sports-integration')})").catch(()=>null);if(result?.time>1){if(result.ad!=='none'||result.guard!=='boolean'||result.integration!=='kept')throw Error('Sports filtering or player integration failed');decoded=true;break;}}if(!decoded)await new Promise(r=>setTimeout(r,100));}if(!decoded)throw Error('Sports embedded video failed for source '+index);await toolbar.webContents.executeJavaScript("document.querySelector('#fullscreen').click()");for(let i=0;i<30&&!main.isFullScreen();i++)await new Promise(r=>setTimeout(r,100));if(!main.isFullScreen())throw Error('Sports fullscreen failed');closePlayer();if(main.isFullScreen())throw Error('Sports Back did not restore browsing');console.log('Sports URL/HTML source decoded with ad filtering and storage integration',index);}
}finally{closePlayer();await fixture.close();}
console.log('Single-window movie/live playback, actual fullscreen, Back and preserved browsing smoke checks passed');app.exit(0);}catch(error){console.error(error);app.exit(1);}}
});
app.on('window-all-closed',()=>app.quit());
