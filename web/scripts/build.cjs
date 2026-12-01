const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const publicDir=path.join(__dirname,'../public');
const required=['index.html','app.js','browser.js','playback-sources.js','infinite-scroll.js','web-enhancements.js','web-polish-fixes.js','web-fixes.js','web-router.js','hero-trailer.js','style.css','layouts.css','enhancements.css','zero22.css','zsflix-ui.css','singlebar.css','layouts.js','manifest.json','sw.js','assets/icon.png','assets/zeroplay-wordmark.png','zero-brand-2258.css','assets/tmdb-logo.svg'];
for(const file of required)if(!fs.existsSync(path.join(publicDir,file)))throw Error('Missing website file: '+file);
for(const file of ['app.js','browser.js','playback-sources.js','infinite-scroll.js','web-enhancements.js','web-polish-fixes.js','web-fixes.js','web-router.js','hero-trailer.js','layouts.js','sw.js'])execFileSync(process.execPath,['--check',path.join(publicDir,file)],{stdio:'pipe'});
const manifest=JSON.parse(fs.readFileSync(path.join(publicDir,'manifest.json'),'utf8'));if(manifest.display!=='standalone'||manifest.short_name!=='ZeroPlay')throw Error('Invalid ZeroPlay web manifest');
const html=fs.readFileSync(path.join(publicDir,'index.html'),'utf8');
for(const asset of ['/style.css','/app.js','/web-router.js','/zsflix-ui.css','/singlebar.css','/hero-trailer.js'])if(!html.includes(asset))throw Error('Website shell is not root-safe: '+asset);
// HTTP CSP and HTML CSP are enforced together; all configured frame origins must match.
const root=path.resolve(__dirname,'../..');
const frameOrigins=policy=>{
  const directive=policy.match(/\bframe-src\s+([^;"]+)/);
  if(!directive)throw Error('Missing website frame-src policy');
  return directive[1].trim().split(/\s+/).sort();
};
const frames=frameOrigins(html);
const vercel=JSON.parse(fs.readFileSync(path.join(root,'vercel.json'),'utf8'));
const vercelPolicies=vercel.headers.flatMap(rule=>rule.headers).filter(header=>header.key.toLowerCase()==='content-security-policy');
const netlify=fs.readFileSync(path.join(root,'netlify.toml'),'utf8');
const netlifyPolicy=netlify.match(/^\s*Content-Security-Policy\s*=\s*"([^"]+)"/m);
if(vercelPolicies.length!==1||!netlifyPolicy)throw Error('Missing or ambiguous hosting CSP');
for(const [name,policy] of [['Vercel',vercelPolicies[0].value],['Netlify',netlifyPolicy[1]]]){
  if(JSON.stringify(frameOrigins(policy))!==JSON.stringify(frames))throw Error(name+' frame-src must match the website HTML policy');
}
const sources=require(path.join(publicDir,'playback-sources.js'));
for(const origin of frames){
  if(!sources.trusted(origin)&&!['https://www.youtube.com','https://www.youtube-nocookie.com'].includes(origin))throw Error('Unexpected website frame origin: '+origin);
}
console.log('ZeroPlay 2.2.5.9 website ready for deployment. Configure TMDB_API_KEY in the hosting platform environment.');
