import {createAdClock} from './ad-clock.mjs';
const API='https://nevix-catalog-api.onrender.com/api/private/ad-settings';
export function createNevixAdvertising(sb){
 const clock=createAdClock({intervalSeconds:1500});
 let policy=null,premium=null,video=null,source='',lastPosition=null,cleanup=()=>{},busy=false,revision=0,refreshing=null;
 let note='';
 function renderAdmin(){
  const input=document.getElementById('nevix-ad-switch'),status=document.getElementById('nevix-ad-state');
  if(!input||!status)return;
  input.checked=policy?.enabled===true;
  input.disabled=busy||policy===null;
  status.textContent=note||(policy===null?'Configuración no disponible.':!policy.enabled?'Publicidad desactivada para todos los usuarios.':'Preferencia activada. Sin anuncios comerciales: falta configurar el proveedor y autorizar el contenido.');
 }
 function accept(data){
  if(typeof data?.enabled!=='boolean'||data.intervalSeconds!==1500||!Array.isArray(data.approvedIds))throw Error('invalid_policy');
  policy=data;
  if(!policy.enabled)clock.suspend();
  renderAdmin();
 }
 async function refresh(){
  if(refreshing||busy)return refreshing;
  const version=revision;
  refreshing=(async()=>{
   const [response,user]=await Promise.all([fetch(API,{cache:'no-store',signal:AbortSignal.timeout(12000)}),sb.auth.getUser()]);
   if(!response.ok||user.error||!user.data.user?.id)throw Error('policy_unavailable');
   const plan=await sb.from('nevix_entitlements').select('premium_until').eq('user_id',user.data.user.id).maybeSingle();
   if(plan.error)throw plan.error;
   if(version!==revision)return;
   premium=Boolean(plan.data?.premium_until&&Date.parse(plan.data.premium_until)>Date.now());
   accept(await response.json());
  })().catch(()=>{if(version!==revision)return;policy=null;premium=null;clock.suspend();renderAdmin();}).finally(()=>{refreshing=null;});
  return refreshing;
 }
 function detach(){cleanup();cleanup=()=>{};video=null;source='';lastPosition=null;clock.suspend();}
 function attach(element,id){
  detach();if(!element||typeof id!=='string'||!/^priv-[a-f0-9]{24}$/.test(id))return;
  video=element;source=id;lastPosition=element.currentTime;
  const interrupt=()=>{lastPosition=element.currentTime;clock.suspend();};
  const events=['pause','waiting','stalled','seeking','seeked','ended','emptied','error','ratechange'];
  events.forEach(e=>element.addEventListener(e,interrupt));
  cleanup=()=>events.forEach(e=>element.removeEventListener(e,interrupt));
 }
 function tick(){
  if(!video||!video.isConnected){detach();return;}
  const pos=Number(video.currentTime),moved=Number.isFinite(pos)&&Number.isFinite(lastPosition)&&pos>lastPosition&&pos-lastPosition<=5*Math.max(1,video.playbackRate);
  lastPosition=pos;
  const eligible=policy?.enabled===true&&premium===false&&policy.approvedIds.includes(source);
  if(clock.sample({now:performance.now(),playing:moved&&!video.paused&&!video.ended,eligible,premium:premium===true,source,seeking:video.seeking,buffering:video.readyState<3})){
   // Until an approved provider is connected, no-fill must never interrupt content.
   clock.finishBreak();
  }
 }
 async function save(enabled){
  if(busy)return;
  const key=document.getElementById('private-admin-key')?.value?.trim();
  if(!key){note='Introduce el código de administración para guardar el cambio.';renderAdmin();return;}
  busy=true;revision++;note='Guardando preferencia…';renderAdmin();
  try{
   const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json','X-Nevix-Admin-Key':key},body:JSON.stringify({enabled:Boolean(enabled)}),cache:'no-store',signal:AbortSignal.timeout(15000)});
   const result=await response.json();
   if(!response.ok||result.ok!==true||result.enabled!==Boolean(enabled))throw Error(result.message||'No se confirmó el cambio.');
   note='';accept(result);
  }catch(e){note=String(e?.message||'No se guardó el cambio.');}
  finally{busy=false;renderAdmin();void refresh();}
 }
 document.addEventListener('change',e=>{if(e.target?.id==='nevix-ad-switch')void save(e.target.checked);});
 document.addEventListener('visibilitychange',()=>{clock.suspend();if(!document.hidden)void refresh();});
 setInterval(tick,1000);
 setInterval(()=>{note='';void refresh();},45000);
 void refresh();
 return {attach,detach,renderAdmin,refresh};
}
