import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {normalizeRegistration,identityHash} from './firebase-profile.mjs';
const input={firstName:' María ',lastName:' Pérez ',identity:'v-12.345.678',phone:'0412-1234567',consent:true};
test('normalize Venezuelan identity, accents and mobile number',()=>{const p=normalizeRegistration(input);assert.equal(p.firstName,'María');assert.equal(p.identity,'V12345678');assert.equal(p.phone,'+584121234567');assert.equal(p.privacyVersion,'firebase-v1');});
test('invalid identity, phone, name or consent fail closed',()=>{for(const x of [{identity:'V123'},{phone:'5551234'},{firstName:'99'},{consent:false}])assert.throws(()=>normalizeRegistration({...input,...x}));});
test('profile key uses same uppercase SHA-256 as Firestore rules',async()=>{assert.equal(await identityHash('V12345678'),createHash('sha256').update('V12345678').digest('hex').toUpperCase());});
