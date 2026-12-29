import {connectFirebaseNevix,chooseFirebase} from './firebase-session.mjs';
const el=id=>document.getElementById(id); const form=el('auth-form'),profile=el('profile');
const say=x=>{el('status').textContent=x;};
let app,mode='login',busy=false,lastResend=0;
const messages={
 'auth/invalid-credential':'Correo o contraseña incorrectos.','auth/wrong-password':'Correo o contraseña incorrectos.','auth/user-not-found':'Correo o contraseña incorrectos.',
 'auth/email-already-in-use':'Ya tienes una cuenta en el nuevo sistema. Inicia sesión o recupera la contraseña.',
 'auth/invalid-email':'Revisa el correo electrónico.','auth/weak-password':'La contraseña debe tener al menos 12 caracteres.',
 'auth/too-many-requests':'Demasiados intentos. Espera unos minutos.','auth/network-request-failed':'No se pudo conectar. Comprueba Internet.',
 'invalid_name':'Revisa el nombre y apellido.','invalid_identity':'Revisa la cédula.','invalid_phone':'Revisa el teléfono de Venezuela.',
 'consent_required':'Debes aceptar el uso de tus datos.','invalid_profile':'Revisa los datos.','email_verification_required':'Confirma primero tu correo.',
 'permission-denied':'No fue posible guardar el perfil. Verifica tus datos o consulta con administración si ya tienes una cuenta.'
};
const errorText=e=>messages[e?.code||e?.message]||'No se pudo completar la operación. Intenta nuevamente.';
function setMode(m){mode=['signup','login','reset'].includes(m)?m:'login';form.reset();
 el('title').textContent=mode==='signup'?'Crear cuenta Free':mode==='reset'?'Recuperar contraseña':'Iniciar sesión';
 form.elements.password.disabled=mode==='reset';form.elements.password.required=mode!=='reset';form.elements.password.minLength=mode==='signup'?12:1;form.elements.password.autocomplete=mode==='signup'?'new-password':'current-password';el('password-label').hidden=mode==='reset';
 form.elements.confirm.disabled=mode!=='signup';form.elements.confirm.required=mode==='signup';form.elements.confirm.minLength=12;el('confirm-label').hidden=mode!=='signup';
 el('submit').textContent=mode==='signup'?'Crear cuenta':mode==='reset'?'Enviar enlace':'Iniciar sesión';
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));}
function show(view){for(const [id,visible] of [['tabs',view==='auth'],['auth-form',view==='auth'],['verify',view==='verify'],['profile',view==='profile'],['complete',view==='complete'],['signout',view!=='auth']])el(id).hidden=!visible;}
async function refresh(){
 const user=app.current();if(!user){show('auth');setMode(new URLSearchParams(location.search).get('mode')||'login');return;}
 chooseFirebase(true);
 if(!user.emailVerified){show('verify');el('title').textContent='Confirma tu correo';return;}
 const p=await app.readProfile(user);if(!p){show('profile');el('title').textContent='Completar perfil';return;}
 show('complete');el('title').textContent='Mi cuenta';el('welcome').textContent='Bienvenido, '+p.firstName+'.';
}
async function work(fn){if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn();}catch(e){say(errorText(e));}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}}
async function init(){
 app=await connectFirebaseNevix();el('auth-fields').disabled=false;
 for(const button of document.querySelectorAll('[data-mode]'))button.addEventListener('click',()=>{if(!busy){setMode(button.dataset.mode);say('');}});
 form.addEventListener('submit',e=>{e.preventDefault();const {email,password,confirm}=Object.fromEntries(new FormData(form));void work(async()=>{
  say('Procesando…');
  if(mode==='reset'){try{await app.reset(email);}catch(err){if(err.code!=='auth/user-not-found')throw err;}form.reset();say('Si existe una cuenta, recibirás el enlace de recuperación.');return;}
  if(mode==='signup'){
    if(password.length<12||password!==confirm){say('La contraseña debe tener al menos 12 caracteres y coincidir.');return;}
    await app.signup(email,password);form.reset();await refresh();
    try{await app.verifyEmail();lastResend=Date.now();say('Cuenta creada. Revisa tu correo.');}catch(e){say('Cuenta creada, pero no se pudo enviar el correo. Puedes reenviarlo.');}return;
  }
  await app.login(email,password);form.reset();say('');await refresh();
 });});
 el('check').addEventListener('click',()=>void work(async()=>{const {user}=await app.checkAccount();await refresh();say(user?.emailVerified?'Correo confirmado.':'Aún no has confirmado el correo.');}));
 el('resend').addEventListener('click',()=>void work(async()=>{if(Date.now()-lastResend<60000){say('Espera un minuto antes de reenviar.');return;}await app.verifyEmail();lastResend=Date.now();say('Correo de confirmación reenviado.');}));
 profile.addEventListener('submit',e=>{e.preventDefault();const input=Object.fromEntries(new FormData(profile));input.consent=profile.elements.consent.checked;void work(async()=>{say('Guardando perfil…');await app.createProfile(input);profile.reset();await refresh();say('Perfil guardado.');});});
 el('signout').addEventListener('click',()=>void work(async()=>{await app.signout();profile.reset();await refresh();say('Sesión cerrada.');}));
 el('legacy').addEventListener('click',()=>chooseFirebase(false));
 say('');await refresh();app.onChange(()=>{if(!busy)void refresh().catch(e=>say(errorText(e)));});
}
init().catch(()=>say('No se pudo iniciar Firebase. Vuelve a abrir esta página.'));
