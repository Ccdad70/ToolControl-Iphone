// Shared client, restricted to the NEVIX project.
export async function connectNevix(){
 const response=await fetch('./auth-config.json',{cache:'no-store'});
 if(!response.ok)throw Error('Configuración de acceso no disponible');
 const config=await response.json();
 if(config.supabaseUrl!=='https://phifevfjzjbnmhjtdeeq.supabase.co'||!config.publishableKey.startsWith('sb_publishable_'))throw Error('Proyecto inválido');
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm');
 const sb=createClient(config.supabaseUrl,config.publishableKey,{auth:{storageKey:'nevix-auth-v1',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit'}});
 return {sb,config};
}
