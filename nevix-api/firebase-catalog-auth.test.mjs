import {test} from 'node:test';
import assert from 'node:assert/strict';
import {authorizeFirebaseCatalogue,isNevixFirebaseToken} from './firebase-catalog-auth.mjs';
const config={projectId:'nevix-tv-ea0af',authDomain:'nevix-tv-ea0af.firebaseapp.com',apiKey:'AIzaFAKE_CONFIG_FOR_UNIT_TEST_ONLY_123'};
const now=Math.floor(Date.now()/1000);
const uid='fake-uid',email='fake@example.com';
const payload={iss:'https://securetoken.google.com/nevix-tv-ea0af',aud:'nevix-tv-ea0af',sub:uid,email,email_verified:true,auth_time:now-5,exp:now+300,firebase:{sign_in_provider:'password'}};
const h=(extra={})=>'Bearer fake.'+Buffer.from(JSON.stringify({...payload,...extra})).toString('base64url')+'.fake';
const response=(status,val={})=>new Response(JSON.stringify(val),{status});
const profile={fields:{uid:{stringValue:uid},firstName:{stringValue:'Fake'},privacyVersion:{stringValue:'firebase-v1'}}};
function mock({lookupStatus=200,user={},profileStatus=200,doc=profile}={}){
 const calls=[]; const request=async (url,opts)=>{
 calls.push({url,opts});
 return url.includes('accounts:lookup')?response(lookupStatus,{users:[{localId:uid,email,emailVerified:true,validSince:now-10,...user}]}):response(profileStatus,doc);
 };return {calls,request};
}
const run=(header,m,cfg=config)=>authorizeFirebaseCatalogue(header,m.request,()=>undefined,cfg);
test('verified Firebase user with own profile, routed without admin privileges',async()=>{const m=mock();assert.ok(isNevixFirebaseToken(h()));assert.equal(await run(h(),m),200);assert.equal(m.calls.length,2);assert.equal(m.calls[1].opts.headers.Authorization,h());});
test('foreign project, invalid token and config fail closed',async()=>{const m=mock();assert.equal(await run(h({aud:'another'}),m),401);assert.equal(await run('invalid',m),401);assert.equal(await run(h(),m,{...config,projectId:'other'}),503);assert.equal(m.calls.length,0);});
test('unverified, wrong owner or unauthenticated cannot enter',async()=>{assert.equal(await run(h(),mock({user:{emailVerified:false}})),403);assert.equal(await run(h(),mock({user:{localId:'another'}})),401);assert.equal(await run(h(),mock({lookupStatus:400})),401);assert.equal(await run(h({email_verified:false}),mock()),403);});
test('revoked, disabled or expired session denied',async()=>{assert.equal(await run(h(),mock({user:{disabled:true}})),401);assert.equal(await run(h(),mock({user:{validSince:now}})),401);assert.equal(await run(h({exp:now-1}),mock()),401);});
test('no profile, forbidden profile, another UID or unknown error denied',async()=>{assert.equal(await run(h(),mock({profileStatus:404})),403);assert.equal(await run(h(),mock({profileStatus:403})),403);assert.equal(await run(h(),mock({doc:{fields:{uid:{stringValue:'another'}}}})),403);assert.equal(await run(h(),mock({profileStatus:503})),503);});
