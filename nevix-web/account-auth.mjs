// NÉVIX TV — official managed authentication.
import { connectNevix } from './nevix-session.mjs';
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
async function billingRequest(path,method='GET'){
 const {data,error}=await sb.auth.getSession();
 if(error||!data.session)throw Error('session unavailable');
 const r=await fetch(billingApi+path,{method,headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store',signal:AbortSignal.timeout(25000)});
 const result=await r.json();
 if(!r.ok)throw Error(result.error||'stripe_unavailable');
 return result;
}
async function showTestBilling(revision){
 billingButton.disabled=true;billingStatus.textContent='Comprobando Stripe…';
 const params=new URLSearchParams(location.search),returnState=params.get('stripe'),session=params.get('session_id');
 try{
  const state=await billingRequest('/api/stripe/test-status'+(returnState==='success'&&session?'?session_id='+encodeURIComponent(session):''));
  if(revision!==planRevision)return;
  if(state.status==='disabled'){billingStatus.textContent='Pagos de prueba temporalmente no disponibles.';return;}
  if(state.status==='active_test'){
   billingStatus.textContent='Pago de prueba confirmado por Stripe. Membresía de prueba vigente hasta '+new Date(state.premiumUntil).toLocaleDateString('es')+'. Tu plan real no se modificó.';
   billingButton.hidden=true;
  }else{
   billingButton.hidden=false;billingButton.disabled=false;
   billingStatus.textContent=returnState==='cancel'?'Pago cancelado. No se realizó ningún cargo.':returnState==='success'?'El pago de prueba aún no está confirmado. Recarga para comprobarlo.':'Disponible para probar con una tarjeta de prueba de Stripe.';
  }
  if(returnState==='cancel'||state.status==='active_test')history.replaceState(null,'',location.pathname+'?manage=1');
 }catch{if(revision===planRevision){billingButton.hidden=false;billingButton.disabled=false;billingStatus.textContent='No se pudo verificar Stripe. Intenta nuevamente.';}}
}
billingButton.addEventListener('click',async()=>{
 if(billingButton.disabled||!currentUser)return;
 billingButton.disabled=true;billingStatus.textContent='Abriendo Stripe…';
 try{
  const result=await billingRequest('/api/create-checkout-session','POST');
  const url=new URL(result.url);
  if(url.origin!=='https://checkout.stripe.com')throw Error('invalid_checkout');
  location.assign(url.href);
 }catch(e){billingStatus.textContent=e.message==='stripe_test_subscription_exists'?'Ya existe una suscripción de prueba. Recarga para comprobar su estado.':'No se pudo iniciar el pago de prueba. Intenta nuevamente.';billingButton.disabled=false;}
});
function hidePlan(){planRevision++;planCard.hidden=true;options.hidden=false;overview.hidden=false;}
async function showPlan(premium){
 const revision=++planRevision;
 options.hidden=true;overview.hidden=true;planCard.hidden=false;
 document.getElementById('account-plan-label').textContent=premium?'Plan: Premium':'Plan: Free';
 document.getElementById('account-plan-description').textContent=premium?'Disfruta de NÉVIX TV sin su publicidad.':'Tu plan gratuito incluye publicidad cada 25 minutos de reproducción efectiva cuando el servicio esté habilitado.';
 document.getElementById('account-premium-offer').hidden=Boolean(premium);
 const indicator=document.getElementById('account-ad-indicator'),label=document.getElementById('account-ad-label'),detail=document.getElementById('account-ad-detail');
 indicator.dataset.on=String(!premium);label.textContent=premium?'Publicidad desactivada':'Publicidad incluida';
 detail.textContent=premium?'Tu membresía excluye los anuncios de NÉVIX.':'La publicidad comercial está pendiente de conexión.';
 if(premium)return;
 void showTestBilling(revision);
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
 if(error||!data.user){currentUser=null;display('login');say(config.publicRegistrationEnabled?'Inicia sesión o crea una cuenta.':'Registro no habilitado.');return;}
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
