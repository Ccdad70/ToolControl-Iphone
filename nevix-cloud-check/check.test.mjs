import {test} from 'node:test';
import assert from 'node:assert/strict';
import {run} from './check.mjs';
const email = 'nevix-qa-1234567890abcdef12345678@example.com';
const password = 'FakePasswordOnlyForUnitTest123!';
const key = 'AIzaFAKE_LOCAL_TEST_ONLY_00000000000';
const uid = 'mock-firebase-user';
const token = 'fake.'+Buffer.from(JSON.stringify({aud:'nevix-tv-ea0af',iss:'https://securetoken.google.com/nevix-tv-ea0af',sub:uid})).toString('base64url')+'.fake';
const response = (status,data={})=>new Response(JSON.stringify(data),{status});
function mock({allowFirestore=false,failCleanup=false}={}){
  let signups=0, deleted=false;
  const fetcher=async(url,opts)=>{
    if(url.startsWith('https://firestore.googleapis.com/'))return allowFirestore?response(200):response(403,{error:{status:'PERMISSION_DENIED'}});
    const type=new URL(url).pathname.split(':').at(-1);
    const body=JSON.parse(opts.body);
    if(type==='signUp')return ++signups===1?response(200,{localId:uid,idToken:token,email}):response(400,{error:{message:'EMAIL_EXISTS'}});
    if(type==='signInWithPassword')return body.password===password?response(200,{localId:uid,idToken:token}):response(400,{error:{message:'INVALID_LOGIN_CREDENTIALS'}});
    if(type==='lookup') return response(200,{users:[{localId:uid,emailVerified:false}]});
    if(type==='delete'){assert.equal(body.idToken,token);deleted=true;return response(failCleanup?403:200);}
    throw Error('unexpected request');
  };
  return {fetcher,get deleted(){return deleted}};
}
test('checks real API contract using mocks and cleans up test user',async()=>{
  const fake=mock();const result=await run({key,email,password,fetcher:fake.fetcher});
  assert.equal(result.length,8);assert.equal(fake.deleted,true);
});
test('fails closed when Firestore is open; still cleans up',async()=>{
  const fake=mock({allowFirestore:true});
  await assert.rejects(run({key,email,password,fetcher:fake.fetcher}),/anonymous_firestore_read_not_denied/);assert.equal(fake.deleted,true);
});
test('fails if cleanup is not successful',async()=>{
  const fake=mock({failCleanup:true});
  await assert.rejects(run({key,email,password,fetcher:fake.fetcher}),/synthetic_user_cleanup_failed_403/);
});
test('does not transmit real account email',async()=>{
  const fake=mock();
  await assert.rejects(run({key,email:'someone@domain.com',password,fetcher:fake.fetcher}),/synthetic_email_required/);assert.equal(fake.deleted,false);
});
