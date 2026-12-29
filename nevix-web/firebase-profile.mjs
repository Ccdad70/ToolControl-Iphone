export function normalizeRegistration(input){
 const fields=['firstName','lastName','identity','phone'];
 if(!input||!fields.every(x=>typeof input[x]==='string'&&input[x].length<=128))throw Error('invalid_profile');
 const firstName=input.firstName.trim(),lastName=input.lastName.trim(),identity=input.identity.toUpperCase().replace(/[\s.-]/g,'');
 let phone=input.phone.replace(/[\s().-]/g,'');
 if(/^04\d{9}$/.test(phone))phone='+58'+phone.slice(1);
 if(/^584\d{9}$/.test(phone))phone='+'+phone;
 if(![firstName,lastName].every(n=>n.length>=1&&n.length<=80&&/^[\p{L}\p{M} .’'-]+$/u.test(n)&&/\p{L}/u.test(n)))throw Error('invalid_name');
 if(!/^[VE]\d{5,9}$/.test(identity))throw Error('invalid_identity');
 if(!/^\+584\d{9}$/.test(phone))throw Error('invalid_phone');
 if(input.consent!==true)throw Error('consent_required');
 return {firstName,lastName,identity,phone,consent:true,privacyVersion:'firebase-v1'};
}
export async function identityHash(id){
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id)))].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
}
