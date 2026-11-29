// Only the confirmed owner account can administer NÉVIX; no password stored.
export async function authorizeAdministrator(header,config,request=fetch,timeout=ms=>AbortSignal.timeout(ms)){
 const token=typeof header==='string'&&header.startsWith('Bearer ')?header.slice(7):'';
 if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>16000)return 401;
 if(config?.supabaseUrl!=='https://phifevfjzjbnmhjtdeeq.supabase.co'||!config.publishableKey?.startsWith('sb_publishable_'))return 503;
 try{
  const r=await request(config.supabaseUrl+'/auth/v1/user',{headers:{apikey:config.publishableKey,Authorization:'Bearer '+token,Accept:'application/json'},signal:timeout(8000)});
  if(r.status===401||r.status===403)return 401;
  if(!r.ok)return 503;
  const u=await r.json();
  return u?.email_confirmed_at&&!u.is_anonymous&&String(u.email||'').toLowerCase()==='tvnevix@gmail.com'?200:403;
 }catch{return 503;}
}
