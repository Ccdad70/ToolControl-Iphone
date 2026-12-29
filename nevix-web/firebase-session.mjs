import {normalizeRegistration,identityHash} from './firebase-profile.mjs';
const projectId='nevix-tv-ea0af';
const marker='nevix-auth-provider-v2';
export function preferredFirebase(){try{return localStorage.getItem(marker)==='firebase';}catch{return false;}}
export function chooseFirebase(value){try{if(value)localStorage.setItem(marker,'firebase');else localStorage.removeItem(marker);}catch{}}
let connection;
export function connectFirebaseNevix(){
 if(!connection)connection=initialize().catch(e=>{connection=null;throw e;});
 return connection;
}
async function initialize(){
 const r=await fetch('./firebase-web-config.json',{cache:'no-store'});
 if(!r.ok)throw Error('firebase_configuration_unavailable');
 const cfg=await r.json();
 if(cfg.projectId!==projectId||cfg.authDomain!==projectId+'.firebaseapp.com'||!/^AIza[A-Za-z0-9_-]{20,}$/.test(cfg.apiKey||''))throw Error('invalid_project');
 const [appSdk,authSdk,fs]=await Promise.all([
 import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'),
 import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'),
 import('https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js')
 ]);
 const app=appSdk.initializeApp(cfg,'nevix-firebase');
 const auth=authSdk.initializeAuth(app,{persistence:[authSdk.indexedDBLocalPersistence,authSdk.browserLocalPersistence,authSdk.browserSessionPersistence]}),db=fs.getFirestore(app);
 auth.languageCode='es';
 await auth.authStateReady();
 const profileRef=user=>fs.doc(db,'nevix_firebase_profiles',user.uid);
 const current=()=>auth.currentUser;
 async function readProfile(user=current()){
   if(!user?.emailVerified)return null;
   const snap=await fs.getDocFromServer(profileRef(user));return snap.exists()?snap.data():null;
 }
 async function checkAccount(){
   const u=current();if(!u)return {user:null,profile:null};
   await authSdk.reload(u);await authSdk.getIdToken(u,true);
   return {user:u,profile:await readProfile(u)};
 }
 async function createProfile(input){
   const u=current();if(!u?.emailVerified)throw Error('email_verification_required');
   await authSdk.getIdToken(u,true);
   const data=normalizeRegistration(input),hash=await identityHash(data.identity);
   const before=await readProfile(u);if(before)return before;
   const batch=fs.writeBatch(db);
   batch.set(profileRef(u),{...data,uid:u.uid,createdAt:fs.serverTimestamp()});
   batch.set(fs.doc(db,'nevix_firebase_identity_index',hash),{uid:u.uid});
   try{await batch.commit();}catch(e){const exists=await readProfile(u);if(exists)return exists;throw e;}
   return readProfile(u);
 }
 const returnUrl=()=>({url:new URL('./firebase-account.html',location.href).href.split('?')[0],handleCodeInApp:false});
 return {auth,current,readProfile,checkAccount,createProfile,
   async signup(email,password){const r=await authSdk.createUserWithEmailAndPassword(auth,email,password);chooseFirebase(true);return r.user;},
   async login(email,password){const r=await authSdk.signInWithEmailAndPassword(auth,email,password);chooseFirebase(true);return r.user;},
   async signout(){await authSdk.signOut(auth);chooseFirebase(false);},
   verifyEmail:()=>authSdk.sendEmailVerification(current(),returnUrl()),
   reset:email=>authSdk.sendPasswordResetEmail(auth,email,returnUrl()),
   token:()=>{if(!current())throw Error('session_unavailable');return authSdk.getIdToken(current());},
   onChange:cb=>authSdk.onAuthStateChanged(auth,cb)};
}
