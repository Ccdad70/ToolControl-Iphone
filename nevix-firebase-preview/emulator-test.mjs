// Integration smoke test. This script is deliberately restricted to the local demo emulators.
import assert from 'node:assert/strict';
import {randomUUID, randomInt} from 'node:crypto';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
const project='demo-nevix-preview';
const authOrigin='http://127.0.0.1:9099';
const firestoreOrigin='http://127.0.0.1:8080';
const origin='http://127.0.0.1:18787';
const key='demo-preview-fake-api-key';
const endpoint=action=>`${authOrigin}/identitytoolkit.googleapis.com/v1/accounts:${action}?key=${key}`;
const call=async(url,body,method='POST',headers={})=>{
 const res=await fetch(url,{method,headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 return {status:res.status,body:await res.json()};
};
const auth=async(action,body,status=200)=>{const r=await call(endpoint(action),body);assert.equal(r.status,status,`${action} should return HTTP ${status} (returned ${r.status})`);return r.body;};
const profile=async(token,method='GET',body)=>call(origin+'/api/profile',body,method,{Authorization:'Bearer '+token,Origin:origin});
const password='DemoOnly-NotARealPassword-2026!';
const newPassword='DemoOnly-UpdatedPass-2026!';
const email=`nevix-${randomUUID()}@example.invalid`;
const email2=`nevix-${randomUUID()}@example.invalid`;
const row={firstName:'Persona',lastName:'Prueba',identity:'V'+randomInt(10000000,99999999),phone:'0412-0000000',consent:true};
async function confirm(email,idToken){
 await auth('sendOobCode',{requestType:'VERIFY_EMAIL',idToken});
 const result=await call(`${authOrigin}/emulator/v1/projects/${project}/oobCodes`,undefined,'GET');
 assert.equal(result.status,200);const c=result.body.oobCodes.filter(x=>x.email===email&&x.requestType==='VERIFY_EMAIL').at(-1);assert.ok(c,'Local confirmation code available');
 await auth('update',{oobCode:c.oobCode});
 return auth('signInWithPassword',{email,password,returnSecureToken:true});
}
let server;
try {
 // These are local emulator endpoints only. Never use a real Firebase project here.
 assert.equal((await call(`${authOrigin}/emulator/v1/projects/${project}/config`,undefined,'GET')).status,200,'Auth emulator must be running');
 server=spawn(process.execPath,['server.mjs'],{env:{...process.env,NEVIX_FIREBASE_MODE:'emulator',NEVIX_FIREBASE_ORIGIN:origin,FIREBASE_AUTH_EMULATOR_HOST:'127.0.0.1:9099',FIRESTORE_EMULATOR_HOST:'127.0.0.1:8080',PORT:'18787'},stdio:['ignore','ignore','pipe']});
 let startupError='';server.stderr.on('data',b=>{startupError+=b.toString();});
 let ready=false;for(let i=0;i<50;i++){try{ready=(await fetch(origin+'/health')).ok;if(ready)break;}catch{}await delay(200);}
 assert.ok(ready,'Preview server startup failed: '+startupError);
 const config=await call(origin+'/api/config',undefined,'GET');assert.equal(config.body.firebase.projectId,project);assert.equal(config.body.emulator,true);
 const pending=await auth('signUp',{email,password,returnSecureToken:true});
 assert.equal((await profile(pending.idToken,'POST',row)).status,403);console.log('PASS: unverified registration cannot save profile');
 const verified=await confirm(email,pending.idToken);console.log('PASS: local email confirmation and login');
 assert.equal((await profile(verified.idToken)).body.profile,null);
 const saved=await profile(verified.idToken,'POST',row);assert.equal(saved.status,201);assert.deepEqual(saved.body.profile,{firstName:'Persona',lastName:'Prueba',preview:true});
 assert.equal((await profile(verified.idToken,'POST',row)).status,200);assert.equal((await profile(verified.idToken)).body.profile.firstName,'Persona');console.log('PASS: Firestore profile saved durably, idempotent, no cédula or telephone in reply');
 const second=await auth('signUp',{email:email2,password,returnSecureToken:true});const secondVerified=await confirm(email2,second.idToken);
 assert.equal((await profile(secondVerified.idToken,'POST',row)).status,409);assert.equal((await profile(secondVerified.idToken)).body.profile,null);console.log('PASS: duplicate identity rejected across Firebase users');
 const direct=`${firestoreOrigin}/v1/projects/${project}/databases/(default)/documents/preview_nevix_profiles/${verified.localId}`;
 assert.equal((await call(direct,undefined,'GET',{Authorization:'Bearer '+verified.idToken})).status,403);
 assert.equal((await call(direct,{fields:{firstName:{stringValue:'Unauthorized'}}},'PATCH',{Authorization:'Bearer '+verified.idToken})).status,403);console.log('PASS: direct authenticated Firestore reads and writes denied');
 await auth('sendOobCode',{requestType:'PASSWORD_RESET',email});
 const oob=await call(`${authOrigin}/emulator/v1/projects/${project}/oobCodes`,undefined,'GET');const reset=oob.body.oobCodes.filter(x=>x.email===email&&x.requestType==='PASSWORD_RESET').at(-1);assert.ok(reset);
 await auth('resetPassword',{oobCode:reset.oobCode,newPassword});
 await auth('signInWithPassword',{email,password,returnSecureToken:true},400);
 const resetVerified=await auth('signInWithPassword',{email,password:newPassword,returnSecureToken:true});assert.equal((await profile(resetVerified.idToken)).body.profile.firstName,'Persona');console.log('PASS: password reset, old credential rejected, existing profile preserved');
 console.log('All six local emulator integration checks passed. No cloud project was used.');
}finally{if(server)server.kill();}
