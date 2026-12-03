// Read-only membership directory. Only call after server-side owner authorization.
export async function listNevixMembers(config,env=process.env,request=fetch){
 const key=String(env.NEVIX_BILLING_DB_SECRET||env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
 if(config?.supabaseUrl!=='https://phifevfjzjbnmhjtdeeq.supabase.co'||!(/^(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.test(key)))throw Error('directory_unavailable');
 const headers={apikey:key,Accept:'application/json'};if(key.startsWith('eyJ'))headers.Authorization='Bearer '+key;
 async function get(path){const r=await request(config.supabaseUrl+path,{headers,signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('directory_unavailable');return r.json();}
 const users=[];let truncated=false;
 for(let page=1;page<=20;page++){
  const result=await get('/auth/v1/admin/users?page='+page+'&per_page=100');
  if(!Array.isArray(result.users))throw Error('directory_unavailable');
  users.push(...result.users.filter(u=>!u.is_anonymous&&/^[a-f0-9-]{36}$/i.test(u.id)));
  if(result.users.length<100)break;
  if(page===20)truncated=true;
 }
 const profiles=new Map(),plans=new Map();
 for(let i=0;i<users.length;i+=50){
  const ids=users.slice(i,i+50).map(u=>u.id).join(',');
  const [p,e]=await Promise.all([get('/rest/v1/nevix_profiles?select=user_id,first_name,last_name&user_id=in.('+ids+')'),get('/rest/v1/nevix_entitlements?select=user_id,premium_until&user_id=in.('+ids+')')]);
  if(!Array.isArray(p)||!Array.isArray(e))throw Error('directory_unavailable');
  p.forEach(x=>profiles.set(x.user_id,x));e.forEach(x=>plans.set(x.user_id,x));
 }
 const now=Date.now();
 const items=users.map(u=>{const p=profiles.get(u.id),expiry=plans.get(u.id)?.premium_until||null;return {name:[p?.first_name,p?.last_name].filter(Boolean).join(' '),email:u.email||'',registeredAt:u.created_at||null,confirmed:Boolean(u.email_confirmed_at),profileComplete:Boolean(p),administrator:Boolean(u.email_confirmed_at)&&String(u.email||'').toLowerCase()==='tvnevix@gmail.com',plan:expiry&&Date.parse(expiry)>now?'premium':'free',premiumUntil:expiry};});
 return {items,truncated,updatedAt:new Date().toISOString()};
}
