import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, connectAuthEmulator, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, signOut, reload, getIdToken } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
const el=id=>document.getElementById(id), form=el('account'), profile=el('profile');
const say=message=>{el('status').textContent=message;};
let mode='login', busy=false, revision=0, auth, origin, lastResend=0;
const codeMessages={
 'auth/invalid-credential':'Correo o contraseña incorrectos.', 'auth/wrong-password':'Correo o contraseña incorrectos.', 'auth/user-not-found':'Correo o contraseña incorrectos.', 'auth/invalid-email':'Verifica el correo electrónico.',
 'auth/email-already-in-use':'Ya existe una cuenta. Inicia sesión o recupera tu contraseña.', 'auth/too-many-requests':'Demasiados intentos. Intenta más tarde.', 'auth/network-request-failed':'No se pudo conectar. Comprueba Internet.', 'auth/weak-password':'La contraseña no cumple los requisitos.', 'auth/operation-not-allowed':'El acceso por correo y contraseña no está habilitado en Firebase.', 'auth/unauthorized-continue-uri':'El dominio de retorno no está autorizado en Firebase.',
 'invalid_name':'Verifica el nombre y apellido.', 'invalid_identity':'Verifica la cédula de prueba.', 'invalid_phone':'Verifica el teléfono de prueba de Venezuela.', 'consent_required':'Debes aceptar el uso de los datos de prueba.', 'identity_already_registered':'Esa cédula de prueba ya se encuentra registrada.', 'preview_not_authorized':'Este correo no está autorizado para las pruebas.', 'email_verification_required':'Confirma primero tu correo.', 'authentication_required':'Vuelve a iniciar sesión.', 'authentication_unavailable':'El servicio de autenticación no está disponible.'
};
const message=e=>codeMessages[e?.code]||'No se pudo completar la solicitud. Intenta nuevamente.';
function setMode(value){
 mode=value;form.reset();el('title').textContent=value==='signup'?'Crear cuenta de prueba':value==='reset'?'Recuperar contraseña':'Iniciar sesión';
 const password=form.elements.password, confirm=form.elements.confirm;
 el('password-label').hidden=value==='reset';password.disabled=value==='reset';password.required=value!=='reset';password.minLength=value==='signup'?12:1;password.autocomplete=value==='signup'?'new-password':'current-password';
 el('confirm-label').hidden=value!=='signup';confirm.disabled=value!=='signup';confirm.required=value==='signup';confirm.minLength=12;
 el('submit').textContent=value==='signup'?'Crear cuenta':value==='reset'?'Enviar enlace':'Iniciar sesión';
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===value)));
}
function show(view){for(const [id,visible] of [['tabs',view==='account'],['account',view==='account'],['verify',view==='verify'],['profile',view==='profile'],['complete',view==='complete'],['signout',view!=='account']])el(id).hidden=!visible;}
async function api(method,body,user){
 const token=await getIdToken(user,true);const headers={Authorization:`Bearer ${token}`};if(body)headers['Content-Type']='application/json';
 const res=await fetch('/api/profile',{method,headers,body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await res.json();if(!res.ok)throw Object.assign(new Error('Request failed'),{code:data.error});return data;
}
async function refresh(user=auth.currentUser){
 const rev=++revision;
 if(!user){show('account');setMode('login');return;}
 if(!user.emailVerified){show('verify');el('title').textContent='Confirma tu correo';return;}
 try{
   const {profile:row}=await api('GET',null,user);
   if(rev!==revision||auth.currentUser?.uid!==user.uid)return;
   if(!row){show('profile');el('title').textContent='Completar perfil';}
   else{show('complete');el('title').textContent='Mi cuenta';el('welcome').textContent='Bienvenido, '+row.firstName;}
 }catch(err){if(rev===revision){show('verify');el('title').textContent='Verificar cuenta';say(message(err));}}
}
async function work(fn){if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{await fn();}catch(e){say(message(e));}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false);}}
const continueUrl=()=>({url:origin+'/',handleCodeInApp:false});
async function init(){
 const res=await fetch('/api/config',{cache:'no-store'});if(!res.ok)throw Error('config unavailable');const cfg=await res.json();
 if(cfg.origin!==location.origin||cfg.firebase.projectId!==(cfg.emulator?'demo-nevix-preview':'nevix-tv-ea0af')) throw Error('Invalid config');
 auth=getAuth(initializeApp(cfg.firebase));if(cfg.emulator)connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});auth.languageCode='es';origin=cfg.origin;
 document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{if(!busy){setMode(b.dataset.mode);say('');}}));
 form.addEventListener('submit',e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));void work(async()=>{
   say('Procesando…');
   if(mode==='reset'){
     try{await sendPasswordResetEmail(auth,data.email,continueUrl());}catch(e){if(e.code!=='auth/user-not-found')throw e;}
     form.reset();say('Si existe una cuenta, recibirás un enlace de recuperación.');return;
   }
   if(mode==='signup'){
     if(data.password.length<12||data.password!==data.confirm){say('Usa al menos 12 caracteres y confirma la misma contraseña.');return;}
     const {user}=await createUserWithEmailAndPassword(auth,data.email,data.password);form.reset();await refresh(user);
     try{await sendEmailVerification(user,continueUrl());lastResend=Date.now();say('Cuenta creada. Revisa el correo de confirmación.');}catch(e){say('La cuenta se creó, pero no pudimos enviar el correo. Puedes reenviarlo. '+message(e));}return;
   }
   const {user}=await signInWithEmailAndPassword(auth,data.email,data.password);form.reset();say('');await refresh(user);
 });});
 el('check').addEventListener('click',()=>void work(async()=>{const user=auth.currentUser;if(!user)return;await reload(user);await getIdToken(user,true);say(user.emailVerified?'Correo confirmado.':'Aún no se ha confirmado el correo.');await refresh(user);}));
 el('resend').addEventListener('click',()=>void work(async()=>{const user=auth.currentUser;if(!user)return;if(Date.now()-lastResend<60000){say('Espera un minuto antes de reenviar.');return;}await reload(user);if(user.emailVerified){await refresh(user);return;}await sendEmailVerification(user,continueUrl());lastResend=Date.now();say('Correo de confirmación reenviado.');}));
 profile.addEventListener('submit',e=>{e.preventDefault();const data=Object.fromEntries(new FormData(profile));data.consent=profile.elements.consent.checked;void work(async()=>{const user=auth.currentUser;if(!user)return;say('Guardando perfil…');await api('POST',data,user);profile.reset();say('Perfil guardado correctamente.');await refresh(user);});});
 el('signout').addEventListener('click',()=>void work(async()=>{await signOut(auth);profile.reset();say('Sesión cerrada.');}));
 await auth.authStateReady();form.querySelector('fieldset').disabled=false;setMode('login');say('');await refresh();
 onAuthStateChanged(auth,user=>{if(!busy)void refresh(user);});
}
init().catch(()=>say('No se pudo iniciar la conexión segura. Comprueba la configuración del entorno de pruebas.'));
