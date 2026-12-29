import { createHash } from 'node:crypto';
export class RequestError extends Error {
  constructor(status, code) { super(code); this.status=status; this.code=code; }
}
export const identityKey = value => createHash('sha256').update(value).digest('hex');
export function validateProfile(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new RequestError(400, 'invalid_profile');
  const fields=['firstName','lastName','identity','phone','consent'];
  if (Object.keys(body).length!==fields.length || !fields.every(k => Object.hasOwn(body,k))) throw new RequestError(400,'invalid_profile');
  if (fields.slice(0,4).some(k=>typeof body[k]!=='string'||body[k].length>128)) throw new RequestError(400,'invalid_profile');
  const firstName=body.firstName.trim(), lastName=body.lastName.trim();
  const identity=body.identity.toUpperCase().replace(/[\s.-]/g,'');
  let phone=body.phone.replace(/[\s().-]/g,'');
  if(/^04\d{9}$/.test(phone)) phone='+58'+phone.slice(1);
  if(/^584\d{9}$/.test(phone)) phone='+'+phone;
  if (![firstName,lastName].every(n=>n.length>=1&&n.length<=80&&/^[\p{L}\p{M} .’'-]+$/u.test(n)&&/\p{L}/u.test(n))) throw new RequestError(400,'invalid_name');
  if (!/^[VE]\d{5,9}$/.test(identity)) throw new RequestError(400,'invalid_identity');
  if (!/^\+584\d{9}$/.test(phone)) throw new RequestError(400,'invalid_phone');
  if (body.consent!==true) throw new RequestError(400,'consent_required');
  return {firstName,lastName,identity,phone,privacyVersion:'preview-v1'};
}
export function safeProfile(doc) { return {firstName:doc.firstName,lastName:doc.lastName,preview:true}; }
// One atomic transaction makes profile creation idempotent and prevents duplicate identity numbers.
export async function createProfile(db, uid, input, timestamp) {
  const profile=db.collection('preview_nevix_profiles').doc(uid);
  const index=db.collection('preview_nevix_identity_index').doc(identityKey(input.identity));
  return db.runTransaction(async tx=>{
    const prior=await tx.get(profile);
    if(prior.exists) return {created:false,profile:safeProfile(prior.data())};
    const reservation=await tx.get(index);
    if(reservation.exists) throw new RequestError(409,'identity_already_registered');
    const row={...input,uid,createdAt:timestamp()};
    tx.create(index,{uid});
    tx.create(profile,row);
    return {created:true,profile:safeProfile(row)};
  });
}
export async function authenticate(header, verify, projectId, allowedEmails) {
  const match=typeof header==='string'&&header.match(/^Bearer ([A-Za-z0-9_.-]+)$/);
  if(!match || match[1].length>16384) throw new RequestError(401,'authentication_required');
  let token;
  try {token=await verify(match[1]);}
  catch(err){
    const code=String(err?.code||'');
    if(['auth/argument-error','auth/id-token-expired','auth/id-token-revoked','auth/invalid-id-token','auth/user-disabled','auth/user-not-found'].includes(code)) throw new RequestError(401,'authentication_required');
    throw new RequestError(503,'authentication_unavailable');
  }
  if(!token||typeof token.uid!=='string'||!token.uid||token.uid.length>128||token.uid.includes('/')||token.aud!==projectId||token.iss!==`https://securetoken.google.com/${projectId}`) throw new RequestError(401,'authentication_required');
  if(token.email_verified!==true||typeof token.email!=='string') throw new RequestError(403,'email_verification_required');
  if(allowedEmails&&!allowedEmails.has(token.email.toLowerCase())) throw new RequestError(403,'preview_not_authorized');
  return token;
}
