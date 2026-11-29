// NÉVIX TV — official managed authentication.
async function init(){
const form=document.querySelector('#account-form');
const status=document.querySelector('#account-status');
const mode=document.querySelector('#account-mode');
const buttons=document.querySelectorAll('[data-mode]');
const say=x=>{status.textContent=x;};
const config=await fetch('./auth-config.json',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Configuración no disponible');return r.json();});
if(config.supabaseUrl!=='https://phifevfjzjbnmhjtdeeq.supabase.co'||!config.publishableKey.startsWith('sb_publishable_'))throw Error('Invalid project');
const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm');
const sb=createClient(config.supabaseUrl,config.publishableKey,{auth:{persistSession:false,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}});
const redirectTo=config.accountPage;
let recovery=false;
let currentUser=null;
let busy=false;
function display(next){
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
 document.querySelector('#account-submit').textContent=({signup:'Crear cuenta',login:'Entrar',reset:'Enviar enlace',recovery:'Guardar nueva contraseña',profile:'Completar perfil'})[next];
 document.querySelector('#account-signout').hidden=!currentUser;
}
async function loadAccount(){
 const {data,error}=await sb.auth.getUser();
 if(error||!data.user){currentUser=null;display('login');say(config.publicRegistrationEnabled?'Inicia sesión o crea una cuenta.':'Registro no habilitado.');return;}
 currentUser=data.user;
 if(recovery){display('recovery');say('Elige una nueva contraseña.');return;}
 if(!currentUser.email_confirmed_at){say('Confirma tu correo antes de completar tu cuenta.');return;}
 const profile=await sb.from('nevix_profiles').select('first_name,last_name').eq('user_id',currentUser.id).maybeSingle();
 if(profile.error){say('No se pudo consultar tu perfil.');return;}
 if(!profile.data){display('profile');say('Completa tus datos para terminar el registro.');return;}
 const plan=await sb.from('nevix_entitlements').select('premium_until').eq('user_id',currentUser.id).maybeSingle();
 if(plan.error){say('No se pudo consultar el plan.');return;}
 const premium=plan.data?.premium_until&&Date.parse(plan.data.premium_until)>Date.now();
 form.hidden=true;document.querySelector('#account-signout').hidden=false;
 say('Bienvenido, '+profile.data.first_name+'. Plan: '+(premium?'Premium':'Free')+'.');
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
   const {error}=await sb.auth.updateUser({password:values.password});if(error)throw error;form.reset();recovery=false;await sb.auth.signOut();currentUser=null;display('login');say('Contraseña actualizada. Inicia sesión nuevamente.');return;
  }
  if(action==='profile'){
   if(!currentUser?.email_confirmed_at)throw Error('unverified email');
   if(!config.publicRegistrationEnabled)throw Error('registration disabled');
   const identity=values.identity.trim().toUpperCase().replace(/[\s.-]/g,'');
   let phone=values.phone.replace(/[\s().-]/g,'');if(/^04\d{9}$/.test(phone))phone='+58'+phone.slice(1);if(/^584\d{9}$/.test(phone))phone='+'+phone;
   if(!/^[VE]\d{5,9}$/.test(identity)||!/^\+584\d{9}$/.test(phone)){say('Verifica la cédula y el teléfono (+58).');return;}
   if(values.consent!=='on')throw Error('consent required');
   const {error}=await sb.from('nevix_profiles').insert({user_id:currentUser.id,first_name:values.firstName.trim(),last_name:values.lastName.trim(),identity_number:identity,phone,privacy_version:'v1'});
   if(error)throw error;form.reset();await loadAccount();
  }
 }catch{say('No se pudo completar la solicitud. Verifica los datos o vuelve a intentarlo.');}finally{submit.disabled=false;busy=false;}
});
document.querySelector('#account-signout').addEventListener('click',async()=>{await sb.auth.signOut();recovery=false;currentUser=null;form.hidden=false;form.reset();display('login');say('Sesión cerrada.');});
display('login');
await sb.auth.getSession();
await loadAccount();
document.querySelector('#account-fields').disabled=false;
}
init().catch(()=>{document.querySelector('#account-status').textContent='No se pudo iniciar el servicio de cuentas. Recarga la página y vuelve a intentarlo.';});
