import {createAdClock} from './ad-clock.mjs';
import {createImaBreakPlayer} from './nevix-ima-break.mjs?v=adtest2';
const API='https://nevix-catalog-api.onrender.com/api/private/ad-settings';
export function createNevixAdvertising(sb){
 const clock=createAdClock({intervalSeconds:1500});
 const testMode=window.nevixIsAdministrator===true&&(new URLSearchParams(location.search).get('adtest')==='1'||sessionStorage.getItem('nevix-adtest')==='1');
 if(testMode)sessionStorage.removeItem('nevix-adtest');
 const testTag='https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&correlator=';
 let testAttempted=false;
 let policy=null,premium=null,video=null,source='',lastPosition=null,cleanup=()=>{},busy=false,revision=0,refreshing=null;
 let note='',adapter=null,breakSerial=0,breakRunning=false;
 const canAdvertise=()=>Boolean(video?.isConnected&&policy?.enabled===true&&policy?.providerReady===true&&policy?.commercialAdsActive===true&&premium===false&&policy.approvedIds.includes(source)&&typeof policy.adTagUrl==='string'&&policy.adTagUrl.startsWith('https://expensive-pollution.com/'));
 function stopAdapter(resume){breakSerial++;breakRunning=false;try{adapter?.cancel(resume);adapter?.destroy();}catch(_){}adapter=null;clock.finishBreak();clock.suspend();}
 const canTest=()=>Boolean(testMode&&video?.isConnected);
 function syncAdapter(){if(!(testMode?canTest():canAdvertise())){if(adapter)stopAdapter(true);return;}if(!adapter){try{adapter=createImaBreakPlayer(video);void adapter.prepare();}catch(_){adapter=null;}}}
 function renderAdmin(){
  const input=document.getElementById('nevix-ad-switch'),status=document.getElementById('nevix-ad-state');
  if(!input||!status)return;
  input.checked=policy?.enabled===true;
  input.disabled=busy;
  status.textContent=note||(policy===null?'Configuración no disponible.':!policy.enabled?'Publicidad desactivada para todos los usuarios.':policy.commercialAdsActive?'HilltopAds VAST activo para Free en películas autorizadas.':policy.providerReady?'HilltopAds aprobado. Falta habilitar películas con derechos de monetización.':policy.providerConfigured?'HilltopAds configurado. Pendiente de aprobación del sitio.':'Falta configurar el proveedor publicitario.');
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
 function detach(){stopAdapter(false);cleanup();cleanup=()=>{};video=null;source='';lastPosition=null;clock.suspend();}
 function attach(element,id){
  detach();if(!element||typeof id!=='string'||!/^priv-[a-f0-9]{24}$/.test(id))return;
  video=element;source=id;lastPosition=element.currentTime;
  const interrupt=()=>{lastPosition=element.currentTime;clock.suspend();};
  const events=['pause','waiting','stalled','seeking','seeked','ended','emptied','error','ratechange'];
  events.forEach(e=>element.addEventListener(e,interrupt));
  const startTest=()=>{
   if(!testMode||testAttempted||!canTest()||!adapter)return;
   testAttempted=true;const serial=++breakSerial;breakRunning=true;
   element.pause();const status=document.getElementById('player-status');
   if(status)status.textContent='Cargando anuncio de prueba…';
   Promise.resolve(adapter.run(testTag,{preRoll:true})).then(result=>{if(serial!==breakSerial)return;if(status)status.textContent=result==='complete'?'Prueba de anuncio completada (sin monetización).':'Prueba de anuncio: '+result+'; la película continúa.';}).catch(()=>{}).finally(()=>{if(serial!==breakSerial)return;breakRunning=false;lastPosition=element.currentTime;if(element.isConnected&&element.paused&&!element.ended)element.play().catch(()=>{});});
  };
  if(testMode)element.addEventListener('playing',startTest);
  cleanup=()=>{events.forEach(e=>element.removeEventListener(e,interrupt));element.removeEventListener('playing',startTest);};syncAdapter();
 }
 function tick(){
  if(!video||!video.isConnected){detach();return;}
  const pos=Number(video.currentTime),moved=Number.isFinite(pos)&&Number.isFinite(lastPosition)&&pos>lastPosition&&pos-lastPosition<=5*Math.max(1,video.playbackRate);
  lastPosition=pos;
  if(breakRunning)return;
  syncAdapter();
  if(testMode)return;
  const eligible=canAdvertise();
  if(clock.sample({now:performance.now(),playing:moved&&!video.paused&&!video.ended,eligible,premium:premium===true,source,seeking:video.seeking,buffering:video.readyState<3})){
   const serial=++breakSerial;breakRunning=true;
   Promise.resolve(adapter?.run(policy.adTagUrl)).catch(()=>{}).finally(()=>{if(serial!==breakSerial)return;breakRunning=false;clock.finishBreak();lastPosition=video?.currentTime??null;});
  }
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
 document.addEventListener('visibilitychange',()=>{clock.suspend();if(!document.hidden)void refresh();});
 setInterval(tick,1000);
 setInterval(()=>{note='';void refresh();},45000);
 void refresh();
 return {attach,detach,renderAdmin,refresh};
}
