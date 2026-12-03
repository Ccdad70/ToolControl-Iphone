// Client-side IMA adapter. No ad request until an eligible break is due.
const SDK='https://imasdk.googleapis.com/js/sdkloader/ima3.js';
let sdkPromise;
function loadSdk(){
 if(window.google?.ima?.AdsLoader)return Promise.resolve(window.google.ima);
 if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=SDK;script.async=true;
  let timer=setTimeout(()=>fail(),12000);
  function fail(){clearTimeout(timer);script.remove();reject(Error('IMA no disponible'));}
  script.onerror=fail;
  script.onload=()=>{clearTimeout(timer);if(window.google?.ima?.AdsLoader)resolve(window.google.ima);else fail();};
  document.head.append(script);
 }).catch(e=>{sdkPromise=null;throw e;});
 return sdkPromise;
}
export function createImaBreakPlayer(video){
 const shell=video.closest('.player-shell');
 if(!shell)throw Error('No hay reproductor');
 let ima=null,display=null,loader=null,manager=null,initialized=false,disposed=false,active=null,observer=null,preparing=null;
 const overlay=document.createElement('div'),adHost=document.createElement('div'),prompt=document.createElement('button');
 overlay.className='nevix-ima-overlay';overlay.hidden=true;
 adHost.className='nevix-ima-host';prompt.className='nevix-ima-prompt';prompt.type='button';prompt.textContent='Continuar con publicidad';prompt.hidden=true;
 overlay.append(adHost,prompt);shell.append(overlay);
 function dimensions(){
  const r=video.getBoundingClientRect(),s=shell.getBoundingClientRect();
  overlay.style.left=(r.left-s.left+shell.scrollLeft-shell.clientLeft)+'px';
  overlay.style.top=(r.top-s.top+shell.scrollTop-shell.clientTop)+'px';
  overlay.style.width=Math.max(1,r.width)+'px';overlay.style.height=Math.max(1,r.height)+'px';
  if(manager&&active?.started)try{manager.resize(Math.max(1,r.width),Math.max(1,r.height),ima.ViewMode.NORMAL);}catch(_){}
  return {width:Math.max(1,r.width),height:Math.max(1,r.height)};
 }
 function finish(result='no-fill',resume=true){
  const br=active;if(!br)return;
  active=null;clearTimeout(br.timer);
  try{manager?.destroy();}catch(_){}manager=null;
  // Keep one AdsLoader per player; clear the completed request before reuse.
  try{if(br.onError)loader?.removeEventListener(ima.AdErrorEvent.Type.AD_ERROR,br.onError);if(br.onLoaded)loader?.removeEventListener(ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,br.onLoaded);if(br.requested)loader?.contentComplete();}catch(_){}
  prompt.hidden=true;overlay.hidden=true;
  if(resume&&br.pausedByAd&&!disposed&&video.isConnected&&!video.ended)video.play().catch(()=>{});
  br.resolve(br.details?{result,started:br.started}:result);
 }
 function initialize(){
  if(initialized||disposed||!display)return initialized;
  try{display.initialize();initialized=true;}catch(_){}
  return initialized;
 }
 function armGesture(event){
  if(!event.isTrusted||disposed)return;
  if(initialize()&&active&&!active.requested)request();
 }
 async function prepare(){
  if(disposed)return false;
  if(display)return true;
  if(preparing)return preparing;
  preparing=loadSdk().then(value=>{
   if(disposed)return false;
   ima=value;display=new ima.AdDisplayContainer(adHost);loader=new ima.AdsLoader(display);
   return true;
  }).catch(()=>false).finally(()=>{preparing=null;});
  return preparing;
 }
 function describeError(event){try{const e=event.getError();return 'IMA '+e.getErrorCode()+': '+e.getMessage();}catch(_){return 'IMA: error sin código';}}
 function request(){
  const br=active;
  if(!br||br.requested||!initialized||disposed)return;
  if((video.paused&&!br.preRoll)||video.ended||!video.isConnected){finish('not-playing');return;}
  br.requested=true;clearTimeout(br.timer);br.timer=setTimeout(()=>finish('Tiempo de espera de respuesta del anuncio'),30000);prompt.hidden=true;dimensions();
  try{
   if(!loader)loader=new ima.AdsLoader(display);
   br.onError=event=>{if(active===br&&event.getUserRequestContext?.()===br.context)finish(describeError(event));};
   br.onLoaded=event=>{
    if(active!==br||disposed||event.getUserRequestContext?.()!==br.context)return;
    try{
     manager=event.getAdsManager(video);
     const types=ima.AdEvent.Type;
     manager.addEventListener(ima.AdErrorEvent.Type.AD_ERROR,event=>{if(active===br)finish(describeError(event));});
     manager.addEventListener(types.CONTENT_PAUSE_REQUESTED,()=>{
      if(active!==br)return;
      br.pausedByAd=br.pausedByAd||!video.paused;video.pause();
     });
     manager.addEventListener(types.CONTENT_RESUME_REQUESTED,()=>{if(active===br)finish(br.started?'complete':'El anuncio no llegó a comenzar');});
     manager.addEventListener(types.ALL_ADS_COMPLETED,()=>{if(active===br)finish(br.started?'complete':'El anuncio no llegó a comenzar');});
     manager.addEventListener(types.STARTED,()=>{
      if(active!==br)return;
      br.started=true;
      clearTimeout(br.timer);br.timer=setTimeout(()=>finish('timeout'),120000);
     });
     manager.addEventListener(types.LOADED,e=>{
      if(active===br&&!e.getAd()?.isLinear())finish('non-linear');
     });
     const size=dimensions();
     manager.init(size.width,size.height,ima.ViewMode.NORMAL);if(active===br)manager.start();
    }catch(e){finish('IMA: '+String(e?.message||e));}
   };
   loader.addEventListener(ima.AdErrorEvent.Type.AD_ERROR,br.onError);
   loader.addEventListener(ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,br.onLoaded);
   const size=dimensions(),req=new ima.AdsRequest();
   req.adTagUrl=br.tag;
   req.linearAdSlotWidth=size.width;req.linearAdSlotHeight=size.height;
   req.nonLinearAdSlotWidth=size.width;req.nonLinearAdSlotHeight=Math.min(90,size.height);
   req.setAdWillAutoPlay(true);req.setAdWillPlayMuted(Boolean(video.muted));
   loader.requestAds(req,br.context);
  }catch(e){finish('IMA: '+String(e?.message||e));}
 }
 shell.addEventListener('pointerdown',armGesture,true);
 shell.addEventListener('keydown',armGesture,true);
 prompt.addEventListener('click',armGesture);
 if(typeof ResizeObserver==='function'){observer=new ResizeObserver(dimensions);observer.observe(video);observer.observe(shell);}
 window.addEventListener('resize',dimensions);
 return {
  prepare,
  async run(tag,{preRoll=false,details=false}={}){
   if(disposed||active||(!preRoll&&video.paused)||video.ended||typeof tag!=='string'||!tag.startsWith('https://'))return 'not-eligible';
   if(!await prepare()||disposed||(!preRoll&&video.paused)||video.ended)return 'sdk-unavailable';
   return new Promise(resolve=>{
    active={tag,resolve,preRoll,details,context:{},requested:false,pausedByAd:preRoll,started:false,timer:setTimeout(()=>finish('Se requiere tocar Continuar con publicidad'),30000)};
    dimensions();overlay.hidden=false;
    if(initialized)request();else prompt.hidden=false;
   });
  },
  cancel(resume=true){finish('cancelled',resume);},
  destroy(){
   disposed=true;finish('cancelled',false);
   shell.removeEventListener('pointerdown',armGesture,true);shell.removeEventListener('keydown',armGesture,true);
   prompt.removeEventListener('click',armGesture);observer?.disconnect();window.removeEventListener('resize',dimensions);
   try{loader?.destroy();}catch(_){}loader=null;
   try{display?.destroy();}catch(_){}display=null;overlay.remove();
  }
 };
}
