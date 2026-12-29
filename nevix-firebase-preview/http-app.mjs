import { readFile } from 'node:fs/promises';
import { RequestError, authenticate, createProfile, safeProfile, validateProfile } from './profile.mjs';
const files=new Map([['/','index.html'],['/app.mjs','app.mjs'],['/app.css','app.css']]);
const types={'html':'text/html; charset=utf-8','mjs':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8'};
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
function security(res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self' https://www.gstatic.com; style-src 'self'; connect-src 'self' https://www.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com http://127.0.0.1:9099; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
}
async function parseBody(req){
  if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||'')) throw new RequestError(415,'json_required');
  let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>4096) throw new RequestError(413,'request_too_large');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new RequestError(400,'invalid_json');}
}
export function handler({db,verify,projectId,allowedEmails,publicConfig,timestamp,origin}){
 return async(req,res)=>{
  security(res);
  try {
   const path=new URL(req.url,'http://local.invalid').pathname;
   if(req.headers.origin&&req.headers.origin!==origin) throw new RequestError(403,'invalid_origin');
   if(req.method==='GET'&&files.has(path)) {
     const name=files.get(path);const bytes=await readFile(new URL('./public/'+name,import.meta.url));res.writeHead(200,{'Content-Type':types[name.split('.').at(-1)]});return res.end(bytes);
   }
   if(req.method==='GET'&&path==='/api/config') return json(res,200,publicConfig);
   if(req.method==='GET'&&path==='/health') return json(res,200,{ok:true,mode:'firebase-preview'});
   if(path!=='/api/profile'||!['GET','POST'].includes(req.method)) throw new RequestError(404,'not_found');
   if(req.method==='POST'&&req.headers.origin!==origin) throw new RequestError(403,'invalid_origin');
   const token=await authenticate(req.headers.authorization,verify,projectId,allowedEmails);
   if(req.method==='GET'){
     const doc=await db.collection('preview_nevix_profiles').doc(token.uid).get();
     return json(res,200,{profile:doc.exists?safeProfile(doc.data()):null});
   }
   const input=validateProfile(await parseBody(req));
   const result=await createProfile(db,token.uid,input,timestamp);
   return json(res,result.created?201:200,result);
  }catch(err){if(!res.headersSent)json(res,err instanceof RequestError?err.status:503,{error:err instanceof RequestError?err.code:'service_unavailable'});else res.end();}
 };
}
