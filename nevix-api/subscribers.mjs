import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { createHmac, createCipheriv, createDecipheriv, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(scrypt);
const PREFIX='nevix-meta/subscribers-v1/';
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mac=(key,value)=>createHmac('sha256',key).update(value).digest('hex');
const eq=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fail=(status,message)=>Object.assign(new Error(message),{status});
const missing=e=>e?.name==='NoSuchKey'||e?.$metadata?.httpStatusCode===404;
async function json(req){let size=0;const parts=[];for await(const p of req){size+=p.length;if(size>8192)throw fail(413,'Solicitud demasiado grande.');parts.push(p);}try{return JSON.parse(Buffer.concat(parts).toString('utf8'));}catch{throw fail(400,'Solicitud inválida.');}}
function normalizeEmail(x){return typeof x==='string'?x.trim().toLowerCase():'';}
function cleanName(x){return typeof x==='string'?x.trim().replace(/\s+/g,' '):'';}
function validate(data){
 const email=normalizeEmail(data.email),firstName=cleanName(data.firstName),lastName=cleanName(data.lastName);
 const cedula=String(data.cedula||'').toUpperCase().replace(/[\s.-]/g,'');
 let phone=String(data.phone||'').replace(/[\s().-]/g,'');
 if(/^04\d{9}$/.test(phone))phone='+58'+phone.slice(1);
 if(/^584\d{9}$/.test(phone))phone='+'+phone;
 if(!emailPattern.test(email)||email.length>254)throw fail(400,'Correo electrónico inválido.');
 if(!/^[\p{L}\p{M} '’-]{2,80}$/u.test(firstName)||!/^[\p{L}\p{M} '’-]{2,80}$/u.test(lastName))throw fail(400,'Ingresa tu nombre y apellido.');
 if(!/^[VE]\d{5,9}$/.test(cedula))throw fail(400,'Ingresa tu cédula venezolana con prefijo V o E.');
 if(!/^\+584\d{9}$/.test(phone))throw fail(400,'Ingresa un teléfono móvil venezolano válido.');
 if(typeof data.password!=='string'||data.password.length<12||data.password.length>128)throw fail(400,'La contraseña debe tener entre 12 y 128 caracteres.');
 if(data.password!==data.confirmPassword)throw fail(400,'Las contraseñas no coinciden.');
 if(data.consent!==true)throw fail(400,'Debes aceptar el aviso de privacidad.');
 return {email,firstName,lastName,cedula,phone};
}
export function createSubscriberService({send}){
 const secret=String(process.env.NEVIX_SUBSCRIBER_SECRET||'');
 const bucket=String(process.env.R2_BUCKET||'');
 const configured=secret.length>=43&&!!bucket&&!!process.env.R2_ACCOUNT_ID&&!!process.env.R2_ACCESS_KEY_ID&&!!process.env.R2_SECRET_ACCESS_KEY;
 const key=configured?Buffer.from(mac(secret,'encryption-v1'),'hex'):null;
 const client=configured?new S3Client({region:'auto',endpoint:'https://'+process.env.R2_ACCOUNT_ID+'.r2.cloudflarestorage.com',forcePathStyle:true,requestChecksumCalculation:'WHEN_REQUIRED',responseChecksumValidation:'WHEN_REQUIRED',credentials:{accessKeyId:process.env.R2_ACCESS_KEY_ID,secretAccessKey:process.env.R2_SECRET_ACCESS_KEY}}):null;
 const attempts=new Map();let active=0;
 function limit(id,max){const now=Date.now();for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);if(attempts.size>10000)throw fail(429,'Inténtalo más tarde.');const a=attempts.get(id)||{count:0,until:now+15*60*1000};if(++a.count>max)throw fail(429,'Demasiados intentos. Inténtalo más tarde.');attempts.set(id,a);}
 function objectKey(email){return PREFIX+mac(secret,'email:'+email)+'.json';}
 function encrypt(record){const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',key,iv);const payload=Buffer.concat([c.update(JSON.stringify(record),'utf8'),c.final()]);return JSON.stringify({v:1,iv:iv.toString('hex'),tag:c.getAuthTag().toString('hex'),payload:payload.toString('base64')});}
 function decrypt(raw){const x=JSON.parse(raw);const c=createDecipheriv('aes-256-gcm',key,Buffer.from(x.iv,'hex'));c.setAuthTag(Buffer.from(x.tag,'hex'));return JSON.parse(Buffer.concat([c.update(Buffer.from(x.payload,'base64')),c.final()]).toString('utf8'));}
 async function read(email){try{const r=await client.send(new GetObjectCommand({Bucket:bucket,Key:objectKey(email)}));return decrypt(await r.Body.transformToString());}catch(e){if(missing(e))return null;throw e;}}
 async function hash(password,salt){return (await derive(password,salt,64)).toString('hex');}
 const publicAccount=r=>({email:r.email,firstName:r.firstName,lastName:r.lastName,plan:r.premiumUntil&&Date.parse(r.premiumUntil)>Date.now()?'premium':'free',emailVerified:r.emailVerified===true});
 function token(email){const body=Buffer.from(JSON.stringify({email,exp:Date.now()+60*60*1000,nonce:randomBytes(16).toString('hex')})).toString('base64url');return body+'.'+mac(secret,'session:'+body);}
 function session(req){const [body,sig,extra]=String(req.headers.authorization||'').replace(/^Bearer /,'').split('.');if(!body||!sig||extra||!/^[a-f0-9]{64}$/.test(sig)||!eq(sig,mac(secret,'session:'+body)))throw fail(401,'Inicia sesión.');const d=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));if(!d.exp||d.exp<Date.now()||!emailPattern.test(d.email))throw fail(401,'Sesión vencida.');return d.email;}
 async function handle(req,res,url){
  let entered=false;
  try{
   if(!configured||process.env.NEVIX_SUBSCRIBERS_ENABLED!=='true')throw fail(503,'El registro todavía no está habilitado.');
   const ip=String(req.socket.remoteAddress||'unknown');
   if(url.pathname==='/api/subscribers/me'&&req.method==='GET'){const r=await read(session(req));if(!r)throw fail(401,'Inicia sesión.');return send(res,200,{account:publicAccount(r)});}
   if(req.method!=='POST')throw fail(405,'Método no permitido.');
   if(!['/api/subscribers/register','/api/subscribers/login'].includes(url.pathname))throw fail(404,'Ruta no encontrada.');
   limit('ip:'+ip,30);if(active>=4)throw fail(429,'Inténtalo más tarde.');active++;entered=true;
   const data=await json(req);if(!data||typeof data!=='object'||Array.isArray(data))throw fail(400,'Solicitud inválida.');
   const email=normalizeEmail(data.email);if(!emailPattern.test(email)||email.length>254)throw fail(400,'Correo inválido.');
   limit('email:'+mac(secret,email),8);
   if(url.pathname.endsWith('/register')){
    const profile=validate(data);const salt=randomBytes(32).toString('hex');
    const record={...profile,salt,passwordHash:await hash(data.password,salt),emailVerified:false,premiumUntil:null,createdAt:new Date().toISOString(),privacyConsentAt:new Date().toISOString()};
    try{await client.send(new PutObjectCommand({Bucket:bucket,Key:objectKey(email),Body:encrypt(record),ContentType:'application/json',IfNoneMatch:'*'}));}catch(e){if([409,412].includes(e?.$metadata?.httpStatusCode))throw fail(409,'No se pudo registrar. Si ya tienes una cuenta, inicia sesión.');throw e;}
    return send(res,201,{account:publicAccount(record),token:token(email)});
   }
   if(typeof data.password!=='string'||data.password.length>128)throw fail(400,'Credenciales inválidas.');
   const record=await read(email);const computed=await hash(data.password,record?.salt||'0'.repeat(64));
   if(!record||!eq(computed,record.passwordHash))throw fail(401,'Correo o contraseña incorrectos.');
   return send(res,200,{account:publicAccount(record),token:token(email)});
  }catch(e){return send(res,e.status||503,{error:e.status?e.message:'Servicio de cuentas temporalmente no disponible.'});}finally{if(entered)active--;}
 }
 return {handle};
}
