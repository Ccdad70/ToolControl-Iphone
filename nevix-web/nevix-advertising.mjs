import {createAdClock} from './ad-clock.mjs';
import {createImaBreakPlayer} from './nevix-ima-break.mjs?v=production1';
const API='https://nevix-catalog-api.onrender.com/api/private/ad-settings';
export function createNevixAdvertising(sb,{resolvePremium}={}){
 const clock=createAdClock({intervalSeconds:1500});
 let policy=null,premium=null,video=null,source='',lastPosition=null,cleanup=()=>{},busy=false,revision=0,refreshing=null;
 let note='',adapter=null,breakSerial=0,breakRunning=false;
 let diagnostic=null,lastAdResult='Sin solicitudes en esta reproducción';
 function renderPlaybackDiagnostic(){
  if(!diagnostic)return;
  const remaining=Math.max(0,Math.ceil(1500-clock.snapshot().elapsedSeconds));
  const time=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
  const reason=!policy?'Configuración no disponible':!policy.enabled?'Publicidad desactivada':premium===null?'Plan sin verificar':premium===true?'Plan Premium: sin anuncios':!policy.providerReady?'Proveedor no habilitado':!policy.approvedIds.includes(source)?'Película sin autorización de monetización registrada':!policy.commercialAdsActive||!commercialTags().length?'Sin proveedor comercial disponible':breakRunning?'Pausa publicitaria en curso':'Plan Free · próxima pausa en '+time;
  diagnostic.textContent='Publicidad comercial: '+reason+' | '+lastAdResult;
 }
 const canAdvertise=()=>Boolean(video?.isConnected&&policy?.enabled===true&&policy?.providerReady===true&&policy?.commercialAdsActive===true&&premium===false&&policy.approvedIds.includes(source)&&commercialTags().length>0);
 function stopAdapter(resume){breakSerial++;breakRunning=false;try{adapter?.cancel(resume);adapter?.destroy();}catch(_){}adapter=null;clock.finishBreak();clock.suspend();}
 function commercialTags(){
  const tags=Array.isArray(policy?.adProviders)?policy.adProviders:[{name:'HilltopAds',url:policy?.adTagUrl}];
  return tags.filter(t=>{try{const u=new URL(t.url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&((t.name==='HilltopAds'&&u.hostname==='expensive-pollution.com')||(t.name==='Google'&&u.hostname==='pubads.g.doubleclick.net'&&u.pathname==='/gampad/ads'&&!u.searchParams.get('iu')?.includes('/external/')));}catch(_){return false;}});
 }
 function syncAdapter(){if(!canAdvertise()){if(adapter)stopAdapter(true);return;}if(!adapter){try{adapter=createImaBreakPlayer(video);void adapter.prepare();}catch(_){adapter=null;}}}
 function renderAdmin(){
  const input=document.getElementById('nevix-ad-switch'),status=document.getElementById('nevix-ad-state');
  if(!input||!status)return;
  input.checked=policy?.enabled===true;
  input.disabled=busy;
  status.textContent=note||(policy===null?'Configuración no disponible.':!policy.enabled?'Publicidad desactivada para todos los usuarios.':policy.commercialAdsActive?'Publicidad comercial activa para Free en películas autorizadas: '+commercialTags().map(t=>t.name).join(', ')+'.':policy.providerReady?'HilltopAds aprobado. Falta habilitar películas con derechos de monetización.':policy.providerConfigured?'HilltopAds configurado. Pendiente de aprobación del sitio.':'Falta configurar el proveedor publicitario.');
 }
 function accept(data){
  if(typeof data?.enabled!=='boolean'||data.intervalSeconds!==1500||!Array.isArray(data.approvedIds))throw Error('invalid_policy');
  policy=data;
  if(!policy.enabled)clock.suspend();
  if(note.startsWith('No se pudo consultar la publicidad.'))note='';
  renderAdmin();syncAdapter();
 }
 async function refresh(){
  if(refreshing||busy)return refreshing;
  const version=revision;
  const loadPolicy=async()=>{
   try{
    const response=await fetch(API,{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    const data=await response.json();
    if(version!==revision)return;
    accept(data);
   }catch(e){
    if(version!==revision)return;
    policy=null;clock.suspend();syncAdapter();
    note='No se pudo consultar la publicidad. Puedes guardar la preferencia con tu código de administración o recargar.';
    renderAdmin();
   }
  };
  const loadPlan=async()=>{
   try{
    if(resolvePremium){const result=await resolvePremium();if(version!==revision)return;if(typeof result!=='boolean')throw Error('invalid plan');premium=result;syncAdapter();return;}
    const user=await sb.auth.getUser();
    if(user.error||!user.data.user?.id)throw Error('session unavailable');
    const plan=await sb.from('nevix_entitlements').select('premium_until').eq('user_id',user.data.user.id).maybeSingle();
    if(plan.error)throw plan.error;
    if(version!==revision)return;
    const until=plan.data?.premium_until;const expiry=until?Date.parse(until):null;
    premium=until&&!Number.isFinite(expiry)?null:Boolean(expiry&&expiry>Date.now());syncAdapter();
   }catch{
    if(version!==revision)return;
    premium=null;clock.suspend();syncAdapter();
   }
  };
  refreshing=Promise.allSettled([loadPolicy(),loadPlan()]).finally(()=>{refreshing=null;});
  return refreshing;
 }
 function detach(){stopAdapter(false);cleanup();cleanup=()=>{};diagnostic?.remove();diagnostic=null;lastAdResult='Sin solicitudes en esta reproducción';video=null;source='';lastPosition=null;clock.suspend();}
 function attach(element,id){
  detach();if(!element||typeof id!=='string'||!/^priv-[a-f0-9]{24}$/.test(id))return;
  video=element;source=id;lastPosition=element.currentTime;
  const interrupt=()=>{lastPosition=element.currentTime;clock.suspend();};
  const events=['pause','waiting','stalled','seeking','seeked','ended','emptied','error','ratechange'];
  events.forEach(e=>element.addEventListener(e,interrupt));
  cleanup=()=>events.forEach(e=>element.removeEventListener(e,interrupt));
  if(window.nevixIsAdministrator===true){const shell=element.closest('.player-shell');if(shell){diagnostic=document.createElement('div');diagnostic.style.cssText='font-size:12px;color:#b9d4e8;background:#101827;padding:8px 12px;flex-shrink:0';shell.querySelector('.player-top')?.after(diagnostic);}}
  syncAdapter();renderPlaybackDiagnostic();
 }
 function tick(){
  if(!video||!video.isConnected){detach();return;}
  const pos=Number(video.currentTime),delta=pos-lastPosition,moved=Number.isFinite(pos)&&Number.isFinite(lastPosition)&&delta>0&&delta<=5*Math.max(1,video.playbackRate);
  lastPosition=pos;
  if(breakRunning){renderPlaybackDiagnostic();return;}
  syncAdapter();
  const eligible=canAdvertise();
  if(clock.sample({now:performance.now(),playing:moved&&!video.paused&&!video.ended,eligible,premium:premium===true,source,seeking:video.seeking,buffering:video.readyState<2})){
   const serial=++breakSerial;breakRunning=true;
   const playBreak=async()=>{
    // Only fall back if no ad actually began; never request extra impressions after playback.
    for(const tag of commercialTags()){
     if(serial!==breakSerial||!canAdvertise()||!video||video.paused||video.ended||!adapter)return;
     lastAdResult='Solicitando anuncio comercial de '+tag.name;renderPlaybackDiagnostic();
     const result=await adapter.run(tag.url,{details:true});
     if(serial!==breakSerial)return;
     const code=typeof result==='string'?result:result?.result;
     lastAdResult=tag.name+': '+(result?.started?'anuncio iniciado; ': 'sin inicio; ')+(code||'sin resultado');renderPlaybackDiagnostic();
     if(result?.started||result?.result==='complete'||result?.result==='cancelled')return;
    }
   };
   Promise.resolve(playBreak()).catch(()=>{if(serial===breakSerial)lastAdResult='Error interno en la solicitud publicitaria';}).finally(()=>{if(serial!==breakSerial)return;breakRunning=false;clock.finishBreak();lastPosition=video?.currentTime??null;renderPlaybackDiagnostic();});
  }
  renderPlaybackDiagnostic();
 }
 async function save(enabled){
  if(busy||window.nevixIsAdministrator!==true)return;
  const key=document.getElementById('private-admin-key')?.value?.trim();
  if(!key){note='Introduce el código de administración del servidor para activar o desactivar la publicidad.';renderAdmin();document.getElementById('private-admin-key')?.focus();return;}
  busy=true;revision++;note='Guardando preferencia…';renderAdmin();
  try{
   const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','X-Nevix-Admin-Key':key,Authorization:'Bearer '+await window.nevixAdminToken()},body:JSON.stringify({enabled:Boolean(enabled)}),cache:'no-store',signal:AbortSignal.timeout(15000)});
   const result=await response.json();
   if(!response.ok||result.ok!==true||result.enabled!==Boolean(enabled))throw Error(result.message||'No se confirmó el cambio.');
   note='';accept(result);
  }catch(e){note=String(e?.message||'No se guardó el cambio.');}
  finally{busy=false;renderAdmin();if(refreshing)void refreshing.then(()=>refresh());else void refresh();}
 }
 document.addEventListener('change',e=>{if(e.target?.id==='nevix-ad-switch')void save(e.target.checked);});
 document.addEventListener('visibilitychange',()=>{clock.suspend();if(video)lastPosition=video.currentTime;if(!document.hidden)void refresh();});
 setInterval(tick,1000);
 setInterval(()=>{note='';void refresh();},45000);
 void refresh();
 return {attach,detach,renderAdmin,refresh};
}

