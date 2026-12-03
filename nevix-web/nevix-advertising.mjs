import {createAdClock} from './ad-clock.mjs';
import {createImaBreakPlayer} from './nevix-ima-break.mjs?v=adtest7';
const API='https://nevix-catalog-api.onrender.com/api/private/ad-settings';
export function createNevixAdvertising(sb){
 const clock=createAdClock({intervalSeconds:1500});
 let demoElapsed=0,runDemo=null,autoDemo=false,demoCountdown=null;
 const admin=window.nevixIsAdministrator===true;
 let savedTest=false;try{savedTest=sessionStorage.getItem('nevix-adtest')==='1';}catch(_){}
 const testMode=new URLSearchParams(location.search).get('adtest')==='1'||savedTest;
 const demoAllowed=admin||testMode;
 let manualTest=false;
 const testTags=[{"name":"Video estándar","url":"https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&correlator="},{"name":"Video que se puede omitir","url":"https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_preroll_skippable&sz=640x480&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&correlator="},{"name":"Video VAST con redirección","url":"https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dredirectlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&correlator="}];
 let demoRequestIndex=0;
 let testAttempted=false;
 let policy=null,premium=null,video=null,source='',lastPosition=null,cleanup=()=>{},busy=false,revision=0,refreshing=null;
 let note='',adapter=null,breakSerial=0,breakRunning=false;
 const canAdvertise=()=>Boolean(video?.isConnected&&policy?.enabled===true&&policy?.providerReady===true&&policy?.commercialAdsActive===true&&premium===false&&policy.approvedIds.includes(source)&&typeof policy.adTagUrl==='string'&&policy.adTagUrl.startsWith('https://expensive-pollution.com/'));
 function stopAdapter(resume){breakSerial++;breakRunning=false;try{adapter?.cancel(resume);adapter?.destroy();}catch(_){}adapter=null;clock.finishBreak();clock.suspend();demoElapsed=0;}
 const canTest=()=>Boolean(demoAllowed&&(autoDemo||manualTest)&&video?.isConnected);
 function syncAdapter(){if(!(autoDemo||manualTest?canTest():canAdvertise())){if(adapter)stopAdapter(true);return;}if(!adapter){try{adapter=createImaBreakPlayer(video);void adapter.prepare();}catch(_){adapter=null;}}}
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
 function detach(){stopAdapter(false);cleanup();cleanup=()=>{};video=null;source='';lastPosition=null;manualTest=false;runDemo=null;autoDemo=false;demoElapsed=0;demoCountdown=null;clock.suspend();}
 function attach(element,id){
  detach();if(!element||typeof id!=='string'||(!demoAllowed&&!/^priv-[a-f0-9]{24}$/.test(id)))return;
  testAttempted=false;autoDemo=testMode;
  video=element;source=id;lastPosition=element.currentTime;
  const interrupt=()=>{lastPosition=element.currentTime;clock.suspend();};
  const events=['pause','waiting','stalled','seeking','seeked','ended','emptied','error','ratechange'];
  events.forEach(e=>element.addEventListener(e,interrupt));
  const shell=element.closest('.player-shell');
  let testPanel=null,button=null,report=null;
  const startTest=()=>{
   if(!demoAllowed||testAttempted||breakRunning||!element.isConnected)return;
   autoDemo=true;testAttempted=true;manualTest=true;syncAdapter();
   if(!adapter){testAttempted=false;manualTest=false;demoElapsed=0;if(report)report.textContent='No se pudo inicializar el reproductor de anuncios.';return;}
   const serial=++breakSerial;breakRunning=true;
   element.pause();if(button)button.disabled=true;if(demoCountdown)demoCountdown.textContent='Anuncio de prueba en curso…';
   const sampleIndex=demoRequestIndex++%testTags.length,sample=testTags[sampleIndex];
   const sampleLabel='Prueba '+(sampleIndex+1)+'/'+testTags.length+' — '+sample.name;
   if(report)report.textContent=sampleLabel+': solicitando anuncio. Si aparece Continuar con publicidad, presiónalo.';
   Promise.resolve(adapter.run(sample.url+Date.now(),{preRoll:true})).then(result=>{if(serial!==breakSerial)return;if(report)report.textContent=sampleLabel+(result==='complete'?': finalizada (sin ingresos).':': '+result+'. La película continúa.');}).catch(()=>{if(serial===breakSerial&&report)report.textContent=sampleLabel+': error al solicitar el anuncio.';}).finally(()=>{if(serial!==breakSerial)return;breakRunning=false;demoElapsed=0;lastPosition=element.currentTime;if(button)button.disabled=false;testAttempted=false;manualTest=false;if(element.isConnected&&element.paused&&!element.ended)element.play().catch(()=>{});});
  };
  const guard=()=>{if(breakRunning&&(autoDemo||manualTest))element.pause();};
  runDemo=startTest;
  if(demoAllowed&&shell){
   testPanel=shell.querySelector('#nevix-visible-ad-test');
   button=testPanel?.querySelector('button')||null;
   report=testPanel?.querySelector('[role="status"]')||null;
   if(button){button.onclick=startTest;button.disabled=false;}
   if(testPanel){demoCountdown=document.createElement('div');demoCountdown.style.cssText='font-size:14px;font-weight:bold;color:#82e6ae';demoCountdown.setAttribute('aria-live','off');demoCountdown.textContent=autoDemo?'Próximo anuncio de prueba: 02:00':'Pulsa Probar anuncio para activar también las repeticiones cada 2 minutos.';testPanel.append(demoCountdown);}
   if(report)report.textContent=testMode?'Prueba automática: anuncio cada 2 minutos de reproducción (sin ingresos).':'Prueba de demostración disponible (sin ingresos).';
   element.addEventListener('play',guard);
  }
  cleanup=()=>{events.forEach(e=>element.removeEventListener(e,interrupt));runDemo=null;element.removeEventListener('play',guard);if(button)button.onclick=null;demoCountdown?.remove();};syncAdapter();
 }
 function tick(){
  if(!video||!video.isConnected){detach();return;}
  const pos=Number(video.currentTime),delta=pos-lastPosition,moved=Number.isFinite(pos)&&Number.isFinite(lastPosition)&&delta>0&&delta<=5*Math.max(1,video.playbackRate);
  lastPosition=pos;
  if(breakRunning)return;
  syncAdapter();
  if(autoDemo){
   if(moved&&!video.paused&&!video.ended&&!video.seeking&&video.readyState>=2)demoElapsed+=delta/Math.max(0.1,video.playbackRate||1);
   const remaining=Math.max(0,Math.ceil(120-demoElapsed));
   if(demoCountdown)demoCountdown.textContent='Próximo anuncio de prueba: '+String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
   if(remaining===0&&runDemo)runDemo();
   return;
  }
  if(manualTest)return;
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
 document.addEventListener('visibilitychange',()=>{clock.suspend();if(video)lastPosition=video.currentTime;if(!document.hidden)void refresh();});
 setInterval(tick,1000);
 setInterval(()=>{note='';void refresh();},45000);
 void refresh();
 return {attach,detach,renderAdmin,refresh};
}
