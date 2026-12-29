import { connectNevix } from './nevix-session.mjs';
import { connectFirebaseNevix,preferredFirebase } from './firebase-session.mjs';
try{sessionStorage.removeItem('nevix-adtest');}catch(_){}
const status=document.querySelector('#nevix-entry-message');
const entryScreen=document.querySelector('#nevix-entry');
const toAccount=()=>location.replace('./account-preview.html');
async function start(){
 const stripeReturn=new URLSearchParams(location.search);
 if(['success','cancel'].includes(stripeReturn.get('stripe'))){
  const next=new URLSearchParams({manage:'1',stripe:stripeReturn.get('stripe')});
  if(stripeReturn.has('session_id'))next.set('session_id',stripeReturn.get('session_id'));
  location.replace('./account-preview.html?'+next.toString());return;
 }
 const hash=new URLSearchParams(location.hash.slice(1));
 if(hash.has('access_token')||hash.has('error')||new URLSearchParams(location.search).has('code')){
  location.replace('./account-preview.html'+location.search+location.hash);return;
 }
 const firebaseMode=preferredFirebase();
 const fb=firebaseMode?await connectFirebaseNevix():null;
 const sb=firebaseMode?null:(await connectNevix()).sb;
 const accountPage=()=>location.replace(firebaseMode?'./firebase-account.html':'./account-preview.html');
 let isAdmin=false;
 async function verify(){
  if(firebaseMode){const {user,profile}=await fb.checkAccount();if(!user?.emailVerified||!profile){accountPage();return false;}isAdmin=false;return true;}
  const {data,error}=await sb.auth.getSession();
  if(error)throw error;
  if(!data.session){if(document.documentElement.dataset.nevixReady==='true'){toAccount();}else{entryScreen.dataset.state='welcome';status.textContent='Tu entretenimiento comienza aquí.';}return false;}
  const user=await sb.auth.getUser();
  if(user.error){if([401,403].includes(user.error.status)){toAccount();return false;}throw user.error;}
  if(!user.data.user?.email_confirmed_at){toAccount();return false;}
  let verifiedAdmin=false;
  if(String(user.data.user.email||'').toLowerCase()==='tvnevix@gmail.com'){
   const r=await fetch('https://nevix-catalog-api.onrender.com/api/account/role',{headers:{Authorization:'Bearer '+data.session.access_token},cache:'no-store',signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error('No se pudo verificar el administrador');
   verifiedAdmin=(await r.json()).administrator===true;
  }
  if(Object.hasOwn(window,'nevixIsAdministrator')&&window.nevixIsAdministrator!==verifiedAdmin){location.reload();return false;}
  isAdmin=verifiedAdmin;
  if(isAdmin)return true;
  const profile=await sb.from('nevix_profiles').select('user_id').eq('user_id',user.data.user.id).maybeSingle();
  if(profile.error)throw profile.error;
  if(!profile.data){toAccount();return false;}
  return true;
 }
 if(!await verify())return;
 const getToken=async()=>{if(firebaseMode)return await fb.token();const {data,error}=await sb.auth.getSession();if(error||!data.session)throw Error('Sesión no disponible');return data.session.access_token;};
 Object.defineProperty(window,'nevixIsAdministrator',{value:isAdmin,writable:false,configurable:false});
 window.nevixAdminToken=async()=>{if(!isAdmin)throw Error('Acceso exclusivo de administración');return await getToken();};
 document.documentElement.dataset.nevixAdministrator=String(isAdmin);
 for(const el of document.querySelectorAll('[data-admin-only]'))el.hidden=!isAdmin;
 // Only the NEVIX catalogue API receives the subscriber access token.
 window.nevixCatalogFetch=async(url,options={})=>{
  const target=new URL(url,location.href);
  if(target.origin!=='https://nevix-catalog-api.onrender.com'||!/^\/api\/(?:movies|series|movie\/[0-9]+|subscriber\/(?:catalog|stream|dubbing\/status))$/.test(target.pathname))throw Error('Ruta no autorizada');
  let token;try{token=await getToken();}catch{accountPage();throw Error('Sesión no disponible');}
  const headers=new Headers(options.headers);headers.set('Authorization','Bearer '+token);
  const response=await fetch(target,{...options,headers});
  if(response.status===401){if(firebaseMode)await fb.signout();else await sb.auth.signOut({scope:'local'});accountPage();}
  return response;
 };
 if(firebaseMode){fb.onChange(u=>{if(!u)accountPage();});const account=document.querySelector('a[aria-label="Mi cuenta"]');if(account)account.href='./firebase-account.html';}else sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')toAccount();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')verify().catch(()=>{location.reload();});});
 // Advertising initialization must never prevent ordinary playback.
 try{const {createNevixAdvertising}=await import('./nevix-advertising.mjs?v=firebase-free-20261229');window.nevixAdvertising=createNevixAdvertising(sb,firebaseMode?{resolvePremium:async()=>{const {user,profile}=await fb.checkAccount();if(!user?.emailVerified||!profile)throw Error('session unavailable');return false;}}:{});}catch(e){window.nevixAdvertising=null;window.nevixAdInitError=String(e?.message||e);console.error('NEVIX advertising initialization',e);}
 const player=document.createElement('script');player.src='./nevix-catalog-app.js?v=apps20261206';
 await new Promise((resolve,reject)=>{player.onload=resolve;player.onerror=()=>reject(Error('No se pudo cargar el catálogo'));document.body.append(player);});
 if(window.nevixCatalogueStarted!==true)throw Error('No se pudo inicializar el catálogo');
 document.documentElement.dataset.nevixReady='true';
 document.querySelector('#nevix-entry').hidden=true;
}
start().catch(()=>{entryScreen.dataset.state='error';status.textContent='No se pudo verificar tu sesión. Comprueba tu conexión y vuelve a intentarlo.';document.querySelector('#nevix-entry-retry').hidden=false;});

