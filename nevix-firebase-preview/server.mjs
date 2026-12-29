import { createServer } from 'node:http';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { handler } from './http-app.mjs';
const emulator=process.env.NEVIX_FIREBASE_MODE!=='authorized-test';
const projectId=emulator?'demo-nevix-preview':'nevix-tv-ea0af';
const port=Number(process.env.PORT||8787);
const origin=process.env.NEVIX_FIREBASE_ORIGIN||`http://127.0.0.1:${port}`;
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid listen port');
if(new URL(origin).origin!==origin) throw Error('NEVIX_FIREBASE_ORIGIN must be an origin');
let config, allowedEmails=null, app;
if(emulator){
 // Fail closed; the emulator mode cannot reach the production project.
 if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080') throw Error('Set both local emulator hosts first');
 if(!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) throw Error('Emulator must run locally');
 config={projectId,apiKey:'demo-preview-fake-api-key',authDomain:'demo-nevix-preview.firebaseapp.com',appId:'1:123456789:web:preview'};
 app=initializeApp({projectId});
}else{
 if(!origin.startsWith('https://')||process.env.FIREBASE_AUTH_EMULATOR_HOST||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Authorized test requires HTTPS and no emulator');
 // Keep credentials in the environment, never in repository files or browser config.
 const account=JSON.parse(process.env.NEVIX_FIREBASE_SERVICE_ACCOUNT_JSON||'{}');
 const raw=JSON.parse(process.env.NEVIX_FIREBASE_WEB_CONFIG||'{}');
 if(account.project_id!==projectId||raw.projectId!==projectId||raw.authDomain!==`${projectId}.firebaseapp.com`||typeof raw.apiKey!=='string'||typeof raw.appId!=='string')throw Error('Wrong Firebase project or incomplete config');
 allowedEmails=new Set((process.env.NEVIX_FIREBASE_TEST_EMAILS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));
 if(!allowedEmails.size)throw Error('No authorized test emails');
 config={projectId,apiKey:raw.apiKey,authDomain:raw.authDomain,appId:raw.appId};
 app=initializeApp({projectId,credential:cert(account)});
}
const auth=getAuth(app), db=getFirestore(app);
const publicConfig={firebase:config,emulator,origin};
// The optional test-email filter applies to all API calls. No existing NEVIX data is touched.
createServer(handler({db,verify:token=>auth.verifyIdToken(token,true),projectId,allowedEmails,publicConfig,timestamp:()=>FieldValue.serverTimestamp(),origin})).listen(port,emulator?'127.0.0.1':'0.0.0.0',()=>console.log('NEVIX Firebase isolated preview running'));
