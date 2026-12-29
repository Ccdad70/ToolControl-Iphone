// NÉVIX TV — official managed authentication.
import { connectNevix } from './nevix-session.mjs';
// Legacy account pages never select a Firebase session implicitly.
try{localStorage.removeItem('nevix-auth-provider-v2');}catch{}
async function init(){
const form=document.querySelector('#account-form');
const status=document.querySelector('#account-status');
const mode=document.querySelector('#account-mode');
const buttons=document.querySelectorAll('[data-mode]');
const say=x=>{status.textContent=x;};
const recoveryLink=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
const {sb,config}=await connectNevix();
const redirectTo=config.accountPage;
let recovery=recoveryLink;
let currentUser=null;
let busy=false;
const planCard=document.getElementById('account-plan');
const options=document.getElementById('account-options');
const overview=document.getElementById('account-plan-overview');
let planRevision=0;
const billingButton=document.getElementById('account-stripe-checkout');
const billingStatus=document.getElementById('account-stripe-status');
const billingApi='https://nevix-catalog-api.onrender.com';
const offer=document.getElementById('account-premium-offer');
billingButton.disabled=true;
billingButton.textContent='Suscribirme por $1.50 al mes';
for(const p of offer.querySelectorAll('p'))if(p.querySelector('small'))p.textContent='Renovación automática mensual. Puedes cancelar cuando quieras; conservarás Premium hasta finalizar el período pagado.';
const overviewNote=overview.querySelector('small');
if(overviewNote)overviewNote.textContent='Suscripción mensual renovable. Cancela desde Mi cuenta en cualquier momento.';
offer.after(billingStatus);
const management=document.createElement('div');
management.className='premium-offer';management.hidden=true;
const manageTitle=document.createElement('strong');manageTitle.textContent='Gestionar suscripción';
const dates=document.createElement('p');dates.setAttribute('aria-live','polite');
const cancelButton=document.createElement('button');cancelButton.type='button';cancelButton.textContent='Cancelar suscripción';
const reactivateButton=document.createElement('button');reactivateButton.type='button';reactivateButton.textContent='Reactivar renovación automática';
const portalButton=document.createElement('button');portalButton.type='button';portalButton.textContent='Actualizar método de pago y ver facturas';
for(const b of [cancelButton,reactivateButton,portalButton]){b.hidden=true;b.disabled=true;b.style.marginTop='8px';}
management.append(manageTitle,dates,cancelButton,reactivateButton,portalButton);
billingStatus.before(management);
let billingBusy=false,localBillingNotice='';
async function billingRequest(path,method='GET'){
 const {data,error}=await sb.auth.getSession();
 if(error||!data.session)throw Error('session_unavailable');
 const r=await fetch(billingApi+path,{method,headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store',signal:AbortSignal.timeout(65000)});
 const result=await r.json();
 if(!r.ok)throw Error(result.error||'stripe_unavailable');
 return result;
}
function dateText(value){const d=new Date(value||'');return Number.isFinite(d.getTime())?d.toLocaleDateString('es',{day:'numeric',month:'long',year:'numeric'}):'';}
function paintPlan(premium){
 document.getElementById('account-plan-label').textContent=premium?'Plan: Premium':'Plan: Free';
 document.getElementById('account-plan-description').textContent=premium?'Disfruta de NÉVIX TV sin su publicidad.':'Tu plan gratuito incluye publicidad cada 25 minutos de reproducción efectiva cuando el servicio esté habilitado.';
 offer.hidden=Boolean(premium);
 const indicator=document.getElementById('account-ad-indicator'),label=document.getElementById('account-ad-label'),detail=document.getElementById('account-ad-detail');
 indicator.dataset.on=String(!premium);label.textContent=premium?'Publicidad desactivada':'Publicidad incluida';
 detail.textContent=premium?'Tu membresía excluye los anuncios de NÉVIX.':'La publicidad comercial está pendiente de conexión.';
}
async function showLiveBilling(revision,initialPremium){
 billingButton.disabled=true;billingButton.hidden=true;management.hidden=true;
 for(const b of [cancelButton,reactivateButton,portalButton]){b.hidden=true;b.disabled=true;}
 billingStatus.textContent='Comprobando la suscripción con Stripe…';
 const params=new URLSearchParams(location.search),returnState=params.get('stripe');
 try{
  const state=await billingRequest('/api/stripe/live-status');
  if(revision!==planRevision)return initialPremium;
  if(!state.available){billingStatus.textContent='Los pagos reales todavía no están disponibles.';return initialPremium;}
  const premium=state.linked?Boolean(state.premiumUntil&&Date.parse(state.premiumUntil)>Date.now()):initialPremium;
  paintPlan(premium);
  billingButton.hidden=state.checkoutAvailable!==true||premium;
  billingButton.disabled=billingButton.hidden;
  if(state.hasSubscription||state.portalAvailable){
   management.hidden=false;
   const messages=[];
   if(premium&&dateText(state.premiumUntil))messages.push('Premium vigente hasta el '+dateText(state.premiumUntil)+'.');
   if(state.cancelScheduled&&dateText(state.cancelAt))messages.push('Renovación cancelada. No habrá otro cobro automático y tu membresía termina el '+dateText(state.cancelAt)+'.');
   else if(dateText(state.nextChargeAt))messages.push('Próxima renovación: '+dateText(state.nextChargeAt)+'.');
   if(!premium&&state.hasSubscription)messages.push('No hay una mensualidad pagada vigente. Revisa tu método de pago.');
   dates.textContent=messages.join(' ');
   cancelButton.hidden=state.canCancel!==true;cancelButton.disabled=cancelButton.hidden;
   reactivateButton.hidden=state.canReactivate!==true;reactivateButton.disabled=reactivateButton.hidden;
   portalButton.hidden=state.portalAvailable!==true;portalButton.disabled=portalButton.hidden;
  }
  billingStatus.textContent=localBillingNotice||(returnState==='cancel'?'Proceso de compra cerrado. Consulta tu estado antes de volver a pagar.':returnState==='success'?(premium?'Pago confirmado y Premium activo.':'Stripe aún no ha confirmado una mensualidad pagada. Recarga para verificar.'):(state.checkoutAvailable||state.hasSubscription||premium?'':'Las suscripciones nuevas todavía no están disponibles.'));
  localBillingNotice='';
  if(returnState==='cancel'||(returnState==='success'&&premium))history.replaceState(null,'',location.pathname+'?manage=1');
  return premium;
 }catch{
  if(revision===planRevision){billingButton.disabled=true;billingButton.hidden=true;billingStatus.textContent='No se pudo comprobar Stripe. Recarga la página antes de realizar cambios.';}
  return initialPremium;
 }
}
async function openStripe(path,expectedOrigin,button){
 if(billingBusy||button.disabled||!currentUser)return;
 billingBusy=true;button.disabled=true;billingStatus.textContent='Abriendo Stripe…';
 try{
  const result=await billingRequest(path,'POST');const url=new URL(result.url);
  if(url.origin!==expectedOrigin)throw Error('invalid_stripe_url');
  location.assign(url.href);
 }catch(e){
  billingStatus.textContent=e.message==='subscription_exists'?'Ya tienes una suscripción. Recarga para verificar su estado.':'No se pudo abrir Stripe. Recarga para intentarlo nuevamente.';
  billingBusy=false;button.disabled=false;
 }
}
billingButton.addEventListener('click',()=>void openStripe('/api/stripe/live-checkout','https://checkout.stripe.com',billingButton));
portalButton.addEventListener('click',()=>void openStripe('/api/stripe/live-portal','https://billing.stripe.com',portalButton));
async function changeRenewal(reactivate){
 const button=reactivate?reactivateButton:cancelButton;
 if(billingBusy||button.disabled||!currentUser)return;
 const message=reactivate?'¿Reactivar el cobro automático mensual de $1.50 al finalizar el período actual?':'¿Cancelar la renovación automática? Conservarás Premium hasta que finalice el período pagado y luego pasarás al plan Free.';
 if(!window.confirm(message))return;
 billingBusy=true;
 for(const b of [cancelButton,reactivateButton,portalButton,billingButton])b.disabled=true;
 billingStatus.textContent='Actualizando la suscripción…';
 try{
  const state=await billingRequest(reactivate?'/api/stripe/live-reactivate':'/api/stripe/live-cancel','POST');
  if(state.success!==true||state.cancelScheduled===reactivate)throw Error('not_confirmed');
  localBillingNotice=reactivate?'Renovación automática reactivada.':'Cancelación confirmada. Conservarás el acceso durante el período que ya pagaste.';
  await loadAccount();
 }catch{
  billingStatus.textContent='No se pudo confirmar el cambio. Recarga para verificar el estado antes de reintentar.';
 }finally{billingBusy=false;}
}
cancelButton.addEventListener('click',()=>void changeRenewal(false));
reactivateButton.addEventListener('click',()=>void changeRenewal(true));
function hidePlan(){planRevision++;planCard.hidden=true;management.hidden=true;billingButton.disabled=true;options.hidden=false;overview.hidden=false;}
async function showPlan(premium){
 const revision=++planRevision;
 options.hidden=true;overview.hidden=true;planCard.hidden=false;
 paintPlan(premium);
 const effectivePremium=await showLiveBilling(revision,premium);
 if(revision!==planRevision||effectivePremium)return;
 const indicator=document.getElementById('account-ad-indicator'),label=document.getElementById('account-ad-label'),detail=document.getElementById('account-ad-detail');
 try{
  const response=await fetch('https://nevix-catalog-api.onrender.com/api/private/ad-settings',{cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Unavailable');
  const policy=await response.json();
  if(revision!==planRevision)return;
  if(typeof policy.enabled!=='boolean')throw Error('Invalid policy');
  indicator.dataset.on=String(policy.enabled);
  label.textContent=policy.enabled?'Publicidad activada':'Publicidad desactivada';
  detail.textContent=policy.enabled?(policy.commercialAdsActive?'Anuncios cada 25 minutos en contenido autorizado.':'Preferencia activa. Anuncios comerciales aún no disponibles.'):'Publicidad desactivada globalmente por administración.';
 }catch{if(revision===planRevision){indicator.dataset.on='true';label.textContent='Publicidad incluida';detail.textContent='No se pudo verificar el estado global de publicidad.';}}
}
function display(next){
 hidePlan();
 mode.value=next;
 form.hidden=false;
 const password=form.elements.password;
 password.autocomplete=next==='login'?'current-password':'new-password';
 password.minLength=['signup','recovery'].includes(next)?12:1;
 form.elements.confirmPassword.minLength=12;
 for(const item of form.querySelectorAll('[data-field]')){
  const show=item.dataset.field.split(' ').includes(next);item.hidden=!show;
  for(const input of item.querySelectorAll('input')){input.disabled=!show;input.required=show&&input.dataset.optional!=='true';}
 }
 document.querySelector('#account-submit').textContent=({signup:'Crear cuenta gratis',login:'Iniciar sesión',reset:'Enviar enlace',recovery:'Guardar nueva contraseña',profile:'Completar perfil'})[next];
 document.querySelector('#account-signout').hidden=!currentUser;
}
async function loadAccount(){
 const {data,error}=await sb.auth.getUser();
 if(error||!data.user){currentUser=null;const requestedMode=new URLSearchParams(location.search).get('mode');display(requestedMode==='signup'&&config.publicRegistrationEnabled?'signup':'login');say(config.publicRegistrationEnabled?'Inicia sesión o crea una cuenta.':'Registro no habilitado.');return;}
 currentUser=data.user;
 if(recovery){display('recovery');say('Elige una nueva contraseña.');return;}
 if(!currentUser.email_confirmed_at){await sb.auth.signOut({scope:'local'});currentUser=null;display('login');say('Confirma tu correo antes de completar tu cuenta.');return;}
 // The verified administrator is a separate operational account, not a duplicate subscriber.
 if(String(currentUser.email||'').toLowerCase()==='tvnevix@gmail.com'){
  const {data:sessionData,error:sessionError}=await sb.auth.getSession();
  if(sessionError||!sessionData.session)throw Error('session unavailable');
  const roleResponse=await fetch('https://nevix-catalog-api.onrender.com/api/account/role',{headers:{Authorization:'Bearer '+sessionData.session.access_token},cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!roleResponse.ok)throw Error('role verification unavailable');
  const role=await roleResponse.json();
  if(role.administrator===true){
   hidePlan();options.hidden=true;overview.hidden=true;form.hidden=true;
   document.querySelector('#account-signout').hidden=false;
   say('Cuenta de administrador verificada. Acceso habilitado.');
   if(new URLSearchParams(location.search).get('manage')!=='1')location.replace('./');
   return;
  }
 }
 const profile=await sb.from('nevix_profiles').select('first_name,last_name').eq('user_id',currentUser.id).maybeSingle();
 if(profile.error){say('No se pudo consultar tu perfil. Recarga para reintentar.');document.querySelector('#account-signout').hidden=false;return;}
 if(!profile.data){display('profile');say('Completa tus datos para terminar el registro.');return;}
 const plan=await sb.from('nevix_entitlements').select('premium_until').eq('user_id',currentUser.id).maybeSingle();
 if(plan.error){say('No se pudo consultar el plan. Recarga para reintentar.');document.querySelector('#account-signout').hidden=false;return;}
 const premium=plan.data?.premium_until&&Date.parse(plan.data.premium_until)>Date.now();
 form.hidden=true;document.querySelector('#account-signout').hidden=false;
 say('Bienvenido, '+profile.data.first_name+'.');
 void showPlan(Boolean(premium));
 if(new URLSearchParams(location.search).get('manage')!=='1')location.replace('./');
}
sb.auth.onAuthStateChange((event)=>{
 if(event==='PASSWORD_RECOVERY'){recovery=true;display('recovery');}
});
for(const btn of buttons)btn.addEventListener('click',()=>{if(currentUser||recovery||busy)return;form.reset();display(btn.dataset.mode);say('');});
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;busy=true;const submit=document.querySelector('#account-submit');submit.disabled=true;say('Procesando…');
 try{
  const values=Object.fromEntries(new FormData(form));const action=mode.value;
  if(!config.publicRegistrationEnabled&&action==='signup'){say('El registro público aún no está habilitado.');return;}
  if(['signup','recovery'].includes(action)&&values.password?.length<12){say('La contraseña debe tener al menos 12 caracteres.');return;}
  if(['signup','recovery'].includes(action)&&values.password!==values.confirmPassword){say('Las contraseñas no coinciden.');return;}
  if(action==='signup'){
   const {error}=await sb.auth.signUp({email:values.email,password:values.password,options:{emailRedirectTo:redirectTo}});
   if(error)throw error;form.reset();say('Revisa tu correo para continuar con la confirmación.');return;
  }
  if(action==='login'){
   const {error}=await sb.auth.signInWithPassword({email:values.email,password:values.password});if(error)throw error;form.reset();await loadAccount();return;
  }
  if(action==='reset'){
   const {error}=await sb.auth.resetPasswordForEmail(values.email,{redirectTo});if(error)throw error;form.reset();say('Si existe una cuenta válida, recibirás un enlace de recuperación.');return;
  }
  if(action==='recovery'){
   if(!recovery)throw Error('invalid recovery session');
   const {error}=await sb.auth.updateUser({password:values.password});if(error)throw error;form.reset();recovery=false;await sb.auth.signOut({scope:'local'});currentUser=null;display('login');say('Contraseña actualizada. Inicia sesión nuevamente.');return;
  }
  if(action==='profile'){
   if(!currentUser?.email_confirmed_at)throw Error('unverified email');
   if(!config.publicRegistrationEnabled)throw Error('registration disabled');
   const identity=values.identity.trim().toUpperCase().replace(/[\s.-]/g,'');
   let phone=values.phone.replace(/[\s().-]/g,'');if(/^04\d{9}$/.test(phone))phone='+58'+phone.slice(1);if(/^584\d{9}$/.test(phone))phone='+'+phone;
   if(!/^[VE]\d{5,9}$/.test(identity)||!/^\+584\d{9}$/.test(phone)){say('Verifica la cédula y el teléfono (+58).');return;}
   if(values.consent!=='on')throw Error('consent required');
   const {error}=await sb.from('nevix_profiles').insert({user_id:currentUser.id,first_name:values.firstName.trim(),last_name:values.lastName.trim(),identity_number:identity,phone,privacy_version:'v1'});
   if(error?.code==='23505'){say('Ya existe un registro con esa cédula. Accede a tu cuenta original o contacta con administración.');return;}
   if(error)throw error;form.reset();await loadAccount();
  }
 }catch{say('No se pudo completar la solicitud. Verifica los datos o vuelve a intentarlo.');}finally{submit.disabled=false;busy=false;}
});
document.querySelector('#account-signout').addEventListener('click',async()=>{const {error}=await sb.auth.signOut({scope:'local'});if(error){say('No se pudo cerrar la sesión. Intenta nuevamente.');return;}recovery=false;currentUser=null;form.hidden=false;form.reset();display('login');say('Sesión cerrada.');});
display('login');
await sb.auth.getSession();
await loadAccount();
document.querySelector('#account-fields').disabled=false;
}
init().catch(()=>{document.querySelector('#account-status').textContent='No se pudo iniciar el servicio de cuentas. Recarga la página y vuelve a intentarlo.';});

