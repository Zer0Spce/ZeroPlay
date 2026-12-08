/* Shared player inactivity guard. Only hide recognized control bars during playback. */
(function(){
 'use strict';
 if(window.__zeroVidriftIdle227)return;
 window.__zeroVidriftIdle227=true;
 const IDLE_MS=3200;
 let lastActivity=Date.now();
 const hidden=new Map();
 const selectors='.jw-controlbar,.jw-controls,.plyr__controls,.vjs-control-bar,.art-controls,.dplayer-controller,.media-control,.player-controls,[data-testid="player-controls"],[class*="Player_controls"],[class*="player-controls"],[data-zero-controls]';
 const menus='dialog[open],[role="menu"],[role="listbox"],[aria-modal="true"],.vjs-menu-content,.plyr__menu__container,.shaka-settings-menu,.shaka-overflow-menu';
 function visible(node){const s=getComputedStyle(node),r=node.getBoundingClientRect();return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity||1)>0;}
 function restore(node,values){for(const [name,value,priority] of values){if(value)node.style.setProperty(name,value,priority);else node.style.removeProperty(name);}hidden.delete(node);}
 function tick(){
  const video=Array.from(document.querySelectorAll('video')).find(v=>!v.paused&&!v.ended&&v.readyState>=2);
  const menu=Array.from(document.querySelectorAll(menus)).some(visible)||Array.from(document.querySelectorAll('[aria-expanded="true"]')).some(n=>visible(n)&&/settings|quality|resolution|subtitle|caption|audio|speed|menu/i.test(n.getAttribute('aria-label')||n.title||''));
  const idle=!!video&&!video.paused&&!video.seeking&&!menu&&Date.now()-lastActivity>=IDLE_MS;
  for(const [node,values] of hidden)if(!idle||!node.isConnected)restore(node,values);
  if(!idle)return;
  for(const node of document.querySelectorAll(selectors)){
   if(node.querySelector('video,iframe')||node.closest(menus)||node===video||node.contains(video))continue;
   if(!hidden.has(node))hidden.set(node,['opacity','visibility','pointer-events'].map(n=>[n,node.style.getPropertyValue(n),node.style.getPropertyPriority(n)]));
   node.style.setProperty('opacity','0','important');node.style.setProperty('visibility','hidden','important');node.style.setProperty('pointer-events','none','important');
  }
 }
 function wake(event){if(event&&event.isTrusted===false)return;lastActivity=Date.now();tick();}
 for(const event of ['pointermove','mousemove','pointerdown','touchstart','keydown','focusin'])document.addEventListener(event,wake,{capture:true,passive:true});
 for(const event of ['play','pause','seeking','seeked','ended'])document.addEventListener(event,wake,true);
 window.addEventListener('message',e=>{if(window.parent!==window&&e.source===window.parent&&['zeroplay-tv-wake','zerostreams-remote-active'].includes(e.data?.type))wake();});
 window.__zeroIdleWake=()=>wake();
 setInterval(tick,250);tick();
})();
