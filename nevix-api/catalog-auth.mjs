import {isNevixFirebaseToken,authorizeFirebaseCatalogue} from './firebase-catalog-auth.mjs';
// NEVIX catalog authorization: validate remotely with Supabase; never trust client claims.
export async function authorizeLegacyCatalogue(header,config,request=fetch,timeout=ms=>AbortSignal.timeout(ms)){
 const token=typeof header==='string'&&header.startsWith('Bearer ')?header.slice(7):'';
 if(!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)||token.length>16000)return 401;
 if(config?.supabaseUrl!=='https://phifevfjzjbnmhjtdeeq.supabase.co'||typeof config.publishableKey!=='string'||!config.publishableKey.startsWith('sb_publishable_'))return 503;
 const headers={apikey:config.publishableKey,Authorization:'Bearer '+token,Accept:'application/json'};
 try{
  const userResponse=await request(config.supabaseUrl+'/auth/v1/user',{headers,signal:timeout(8000)});
  if(userResponse.status===401||userResponse.status===403)return 401;
  if(!userResponse.ok)return 503;
  const user=await userResponse.json();
  if(!user.email_confirmed_at||user.is_anonymous||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(user.id||''))return 403;
  // The separately verified operational owner does not need a subscriber profile.
  if(String(user.email||'').toLowerCase()==='tvnevix@gmail.com')return 200;
  const profileResponse=await request(config.supabaseUrl+'/rest/v1/nevix_profiles?select=user_id&user_id=eq.'+encodeURIComponent(user.id)+'&limit=1',{headers,signal:timeout(8000)});
  if(profileResponse.status===401)return 401;
  if(!profileResponse.ok)return 503;
  const profile=await profileResponse.json();
  return Array.isArray(profile)&&profile.length===1&&profile[0].user_id===user.id?200:403;
 }catch{return 503;}
}

export async function authorizeCatalogue(header,config,request=fetch,timeout=ms=>AbortSignal.timeout(ms)){
 return isNevixFirebaseToken(header)?authorizeFirebaseCatalogue(header,request,timeout):authorizeLegacyCatalogue(header,config,request,timeout);
}

