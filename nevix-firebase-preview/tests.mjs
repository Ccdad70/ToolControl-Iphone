import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { authenticate, validateProfile, createProfile, identityKey } from './profile.mjs';
import { handler } from './http-app.mjs';
const projectId='demo-nevix-preview';
const verified={uid:'tester-01',email:'tester@example.invalid',email_verified:true,aud:projectId,iss:`https://securetoken.google.com/${projectId}`};
const fake={firstName:'Persona',lastName:'Prueba',identity:'V-12345678',phone:'0412-0000000',consent:true};
const check=(promise,status,code)=>assert.rejects(promise,e=>e.status===status&&e.code===code);
function memoryDb(){
 const rows=new Map();let lock=Promise.resolve();
 const snap=key=>({exists:rows.has(key),data:()=>rows.get(key)});
 const ref=key=>({key,get:async()=>snap(key)});
 return {rows,collection:name=>({doc:id=>ref(name+'/'+id)}),runTransaction(fn){const task=lock.then(async()=>{const writes=[];const result=await fn({get:async r=>snap(r.key),create:(r,value)=>writes.push([r.key,value])});for(const [key,value]of writes){if(rows.has(key))throw Error('already exists');rows.set(key,value);}return result;});lock=task.catch(()=>{});return task;}};
}
test('normalize Venezuelan profile and preserve consent version',()=>assert.deepEqual(validateProfile(fake),{firstName:'Persona',lastName:'Prueba',identity:'V12345678',phone:'+584120000000',privacyVersion:'preview-v1'}));
test('reject client role, premium, uid and arbitrary extra fields',()=>{for(const p of ['admin','premium','uid','role'])assert.throws(()=>validateProfile({...fake,[p]:true}),{code:'invalid_profile'});});
test('reject invalid identity, telephone, name and consent',()=>{for(const [value,code]of [[{identity:'12345'},'invalid_identity'],[{phone:'555'},'invalid_phone'],[{firstName:'<script>'},'invalid_name'],[{lastName:'--'},'invalid_name'],[{consent:false},'consent_required']])assert.throws(()=>validateProfile({...fake,...value}),{code});});
test('require bearer token and verified email',async()=>{await check(authenticate('',async()=>verified,projectId),401,'authentication_required');await check(authenticate('Bearer token',async()=>({...verified,email_verified:false}),projectId),403,'email_verification_required');});
test('reject wrong Firebase project and issuer',async()=>{await check(authenticate('Bearer token',async()=>({...verified,aud:'other'}),projectId),401,'authentication_required');await check(authenticate('Bearer token',async()=>({...verified,iss:'https://other.example'}),projectId),401,'authentication_required');});
test('reject disabled, expired or revoked token; fail closed when service is down',async()=>{for(const code of ['auth/user-disabled','auth/id-token-expired','auth/id-token-revoked'])await check(authenticate('Bearer token',async()=>{throw {code};},projectId),401,'authentication_required');await check(authenticate('Bearer token',async()=>{throw Error('network');},projectId),503,'authentication_unavailable');});
test('authorized-test allowlist cannot be bypassed',async()=>{await check(authenticate('Bearer token',async()=>verified,projectId,new Set(['other@example.invalid'])),403,'preview_not_authorized');assert.equal((await authenticate('Bearer token',async()=>verified,projectId,new Set([verified.email]))).uid,verified.uid);});
test('atomic one-per-identity reservation and retry safety',async()=>{const db=memoryDb(),valid=validateProfile(fake),clock=()=>0;const [first,retry]=await Promise.all([createProfile(db,'a',valid,clock),createProfile(db,'a',valid,clock)]);assert.equal(first.created,true);assert.equal(retry.created,false);assert.equal(db.rows.size,2);await check(createProfile(db,'b',valid,clock),409,'identity_already_registered');assert.equal(db.rows.size,2);assert.ok(db.rows.has('preview_nevix_identity_index/'+identityKey(valid.identity)));assert.deepEqual(first.profile,{firstName:'Persona',lastName:'Prueba',preview:true});});
test('concurrent different owners cannot claim same identity',async()=>{const db=memoryDb(),v=validateProfile(fake);const results=await Promise.allSettled([createProfile(db,'u1',v,()=>0),createProfile(db,'u2',v,()=>0)]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.filter(x=>x.status==='rejected')[0].reason.code,'identity_already_registered');});
test('HTTP profile lifecycle: unverified blocked, own profile saved, no PII in response, origin protected',async()=>{
 const db=memoryDb();let origin;
 const verify=async token=>token==='verified'?verified:token==='other'?{...verified,uid:'other'}:{...verified,email_verified:false};
 const server=createServer((req,res)=>handler({db,verify,projectId,publicConfig:{emulator:true},timestamp:()=>0,origin})(req,res));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 try{
  const req=(token,method='GET',body,site=origin)=>fetch(origin+'/api/profile',{method,headers:{Authorization:'Bearer '+token,Origin:site,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  assert.equal((await req('pending','POST',fake)).status,403);
  assert.equal((await req('verified','POST',fake,'https://other.example')).status,403);
  assert.deepEqual(await (await req('verified')).json(),{profile:null});
  const created=await req('verified','POST',fake);assert.equal(created.status,201);assert.equal(created.headers.get('cache-control'),'no-store');assert.deepEqual(await created.json(),{created:true,profile:{firstName:'Persona',lastName:'Prueba',preview:true}});
  assert.equal((await req('verified','POST',fake)).status,200);assert.deepEqual(await (await req('other')).json(),{profile:null});assert.equal((await req('other','POST',fake)).status,409);
  assert.equal((await req('other','POST',{...fake,admin:true})).status,400);
  assert.equal((await fetch(origin+'/api/profile')).status,401);
  assert.equal((await fetch(origin+'/')).status,200);assert.equal((await fetch(origin+'/server.mjs')).status,404);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
