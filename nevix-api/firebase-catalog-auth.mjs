// End-user Firebase authorization; no administrator credential or migration by e-mail.
import {readFileSync} from 'node:fs';
const PROJECT='nevix-tv-ea0af';
const issuer='https://securetoken.google.com/'+PROJECT;
let cfg=null;
try{cfg=JSON.parse(readFileSync(new URL('../nevix-web/firebase-web-config.json',import.meta.url),'utf8'));}catch{}
function parse(header){
 const token=typeof header==='string'&&header.startsWith('Bearer ')?header.slice(7):'';
 if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>16000)return {};
 try{return {token,claims:JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'))};}catch{return {};}
}
// Unverified claims only route a token to the correct authority; never grant access.
export function isNevixFirebaseToken(header){return parse(header).claims?.iss===issuer;}
export async function authorizeFirebaseCatalogue(header,request=fetch,timeout=ms=>AbortSignal.timeout(ms),config=cfg){
 const {token,claims}=parse(header);
 if(!token||claims?.iss!==issuer||claims.aud!==PROJECT||typeof claims.sub!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(claims.sub))return 401;
 if(config?.projectId!==PROJECT||config.authDomain!==PROJECT+'.firebaseapp.com'||!/^AIza[A-Za-z0-9_-]{20,}$/.test(config.apiKey||''))return 503;
 try{
   // This endpoint validates the Firebase ID token with its issuing project.
   const lookup=await request('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(config.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),signal:timeout(8000)});
   if([400,401,403].includes(lookup.status))return 401;
   if(!lookup.ok)return 503;
   const data=await lookup.json(), user=data.users?.[0];
   if(data.users?.length!==1||user?.localId!==claims.sub||user.disabled===true)return 401;
   // Also reject credentials older than an explicitly returned revocation timestamp.
   if(!Number.isFinite(claims.auth_time)||!Number.isFinite(claims.exp)||claims.exp<=Math.floor(Date.now()/1000)||(user.validSince!=null&&(!Number.isFinite(Number(user.validSince))||claims.auth_time<Number(user.validSince))))return 401;
   if(user.emailVerified!==true||claims.email_verified!==true||typeof user.email!=='string'||user.email!==claims.email||claims.firebase?.sign_in_provider!=='password')return 403;
   // Firestore enforces verified, owner-only read access with the very same token.
   const uri='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents/nevix_firebase_profiles/'+encodeURIComponent(claims.sub);
   const r=await request(uri,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:timeout(8000)});
   if(r.status===401)return 401;
   if(r.status===403||r.status===404)return 403;
   if(!r.ok)return 503;
   const profile=await r.json();
   return profile.fields?.uid?.stringValue===claims.sub&&typeof profile.fields?.firstName?.stringValue==='string'&&profile.fields?.privacyVersion?.stringValue==='firebase-v1'?200:403;
 }catch{return 503;}
}
