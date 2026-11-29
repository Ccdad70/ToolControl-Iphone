import { randomUUID } from 'node:crypto';

const APP='nevix_tv_live';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const CUSTOMER=/^cus_[A-Za-z0-9]+$/;
const SESSION=/^cs_live_[A-Za-z0-9_]+$/;
const SUB=/^sub_[A-Za-z0-9]+$/;
const BLOCKING=new Set(['active','trialing','past_due','unpaid','incomplete','paused']);
const EVENTS=new Set(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','invoice.paid','invoice.payment_failed','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted']);
const httpError=(status,code)=>Object.assign(new Error(code),{status,code});
const idOf=x=>typeof x==='string'?x:x?.id;
const iso=s=>s?new Date(s*1000).toISOString():null;
const safeError=e=>String(e?.type||e?.code||e?.name||'Error').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,80);
export function isLivePrice(p,price){
 return p?.id===price&&p.livemode===true&&p.active===true&&p.currency==='usd'&&p.unit_amount===150&&p.recurring?.interval==='month'&&p.recurring?.interval_count===1;
}
export function ownedSubscription(s,uid,customer,price){
 const items=s?.items?.data||[];
 return s?.livemode===true&&SUB.test(s.id||'')&&idOf(s.customer)===customer&&s.metadata?.nevix_app===APP&&s.metadata?.nevix_user_id===uid&&!s.items?.has_more&&items.length===1&&items[0].quantity===1&&idOf(items[0].price)===price;
}
export function paidLineEnd(invoice,lines,sub,price){
 if(invoice?.livemode!==true||invoice.status!=='paid'||invoice.currency!=='usd'||invoice.amount_paid<150||invoice.paid_out_of_band===true)return 0;
 const invoiceSub=idOf(invoice.parent?.subscription_details?.subscription||invoice.subscription);
 if(invoiceSub!==sub)return 0;
 return Math.max(0,...lines.filter(l=>{
  const details=l.parent?.subscription_item_details;
  return idOf(l.pricing?.price_details?.price||l.price)===price&&l.quantity===1&&Number(l.amount)>0&&!(details?.proration||l.proration)&&(!details?.subscription||idOf(details.subscription)===sub);
 }).map(l=>Number(l.period?.end)||0));
}

export function createLiveBilling({origin,authConfig,authorize,send,env=process.env}){
 const price=String(env.STRIPE_LIVE_PRICE_ID||'price_1UhGDHBkZ7stPyMFzX4KX4bX').trim();
 const key=String(env.STRIPE_LIVE_SECRET_KEY||'').trim();
 const secret=String(env.STRIPE_LIVE_WEBHOOK_SECRET||'').trim();
 const dbSecret=String(env.NEVIX_BILLING_DB_SECRET||env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
 const keyOK=/^(?:sk|rk)_live_[A-Za-z0-9]+$/.test(key);
 const signatureOK=/^whsec_[A-Za-z0-9]+$/.test(secret);
 const dbOK=(/^sb_secret_[A-Za-z0-9_-]+$/.test(dbSecret)||/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(dbSecret))&&authConfig?.supabaseUrl==='https://phifevfjzjbnmhjtdeeq.supabase.co';
 const requested=env.STRIPE_LIVE_CHECKOUT_ENABLED==='true';
 const accountPage=origin+'/account-preview.html?manage=1';
 let clientPromise,readinessCache=null,readinessAt=0;
 async function stripe(){
  if(!keyOK)throw httpError(503,'live_key_missing');
  if(!clientPromise)clientPromise=import('stripe').then(({default:Stripe})=>new Stripe(key,{timeout:12000,maxNetworkRetries:1})).catch(e=>{clientPromise=null;throw e;});
  return clientPromise;
 }
 async function db(path,{method='GET',body,prefer}={}){
  if(!dbOK)throw httpError(503,'billing_database_not_configured');
  const headers={apikey:dbSecret,Accept:'application/json','Content-Type':'application/json'};
  if(dbSecret.startsWith('eyJ'))headers.Authorization='Bearer '+dbSecret;
  if(prefer)headers.Prefer=prefer;
  const r=await fetch(authConfig.supabaseUrl+'/rest/v1/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw httpError(503,'billing_database_unavailable');
  const raw=await r.text();return raw?JSON.parse(raw):null;
 }
 const accountPath='nevix_billing_accounts';
 const eq=(col,value)=>col+'=eq.'+encodeURIComponent(value);
 async function rowFor(uid){return (await db(accountPath+'?'+eq('user_id',uid)+'&limit=1'))?.[0]||null;}
 async function user(req){
  const access=await authorize(req.headers.authorization,authConfig);
  if(access!==200)throw httpError(access,'subscriber_access_required');
  const r=await fetch(authConfig.supabaseUrl+'/auth/v1/user',{headers:{apikey:authConfig.publishableKey,Authorization:req.headers.authorization,Accept:'application/json'},signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw httpError(r.status===401||r.status===403?401:503,'subscriber_access_required');
  const u=await r.json();
  if(!UUID.test(u.id||'')||!u.email_confirmed_at||u.is_anonymous)throw httpError(403,'subscriber_access_required');
  return {id:u.id,email:typeof u.email==='string'?u.email:undefined};
 }
 async function locked(uid,fn){
  if(!UUID.test(uid))throw httpError(400,'invalid_user');
  await db(accountPath+'?on_conflict=user_id',{method:'POST',body:{user_id:uid},prefer:'resolution=ignore-duplicates,return=minimal'});
  const token=randomUUID(),now=new Date().toISOString();
  const rows=await db(accountPath+'?'+eq('user_id',uid)+'&lock_until=lt.'+encodeURIComponent(now),{method:'PATCH',body:{lock_token:token,lock_until:new Date(Date.now()+180000).toISOString()},prefer:'return=representation'});
  if(rows?.length!==1)throw httpError(409,'billing_busy');
  const row=rows[0];
  const update=async body=>{
   const result=await db(accountPath+'?'+eq('user_id',uid)+'&'+eq('lock_token',token)+'&lock_until=gt.'+encodeURIComponent(new Date().toISOString()),{method:'PATCH',body,prefer:'return=representation'});
   if(result?.length!==1)throw httpError(409,'billing_lock_expired');
   Object.assign(row,result[0]);return row;
  };
  try{return await fn(row,update,token);}
  finally{await db(accountPath+'?'+eq('user_id',uid)+'&'+eq('lock_token',token),{method:'PATCH',body:{lock_token:null,lock_until:new Date(0).toISOString()},prefer:'return=minimal'}).catch(()=>{});}
 }
 async function checkReady(force=false){
  if(!force&&readinessCache&&Date.now()-readinessAt<60000)return readinessCache;
  const out={key:keyOK,webhook:signatureOK,database:false,price:false,tax:false,portal:false,checkoutAvailable:false};
  if(dbOK)try{await db(accountPath+'?select=user_id&limit=0');out.database=true;}catch{}
  if(keyOK)try{
   const s=await stripe();
   const p=await s.prices.retrieve(price,{expand:['product']});
   out.price=isLivePrice(p,price);
   // Ohio registration and inclusive pricing must be confirmed before accepting live money.
   out.tax=p.tax_behavior==='inclusive'&&typeof p.product==='object'&&p.product.tax_code==='txcd_10402200'&&env.STRIPE_LIVE_TAX_CONFIRMED==='true';
   const portalId=String(env.STRIPE_LIVE_PORTAL_CONFIG_ID||'').trim();
   if(/^bpc_[A-Za-z0-9]+$/.test(portalId)){
    try{
     const cfg=await s.billingPortal.configurations.retrieve(portalId);
     out.portal=cfg.livemode===true&&cfg.active===true&&cfg.features?.payment_method_update?.enabled===true;
    }catch{}
   }
  }catch(e){console.warn('NÉVIX Stripe live readiness provider error '+safeError(e));}
  out.checkoutAvailable=requested&&out.key&&out.webhook&&out.database&&out.price&&out.tax&&out.portal;
  readinessCache=out;readinessAt=Date.now();return out;
 }
 async function readiness(){
  const r=await checkReady(true);
  console.log('NÉVIX Stripe live readiness: key='+r.key+' webhook='+r.webhook+' database='+r.database+' price='+r.price+' tax='+r.tax+' portal='+r.portal+' checkout_enabled='+r.checkoutAvailable);
 }
 async function customer(s,u,row,update){
  if(row.stripe_customer_id){
   if(!CUSTOMER.test(row.stripe_customer_id))throw httpError(503,'billing_customer_invalid');
   const c=await s.customers.retrieve(row.stripe_customer_id);
   if(c.deleted||c.livemode!==true||c.metadata?.nevix_app!==APP||c.metadata?.nevix_user_id!==u.id)throw httpError(503,'billing_customer_invalid');
   return c.id;
  }
  // Customer creation is idempotent; no payment can occur before the mapping is stored.
  const c=await s.customers.create({metadata:{nevix_app:APP,nevix_user_id:u.id}},{idempotencyKey:'nevix-live-customer-'+u.id});
  if(!CUSTOMER.test(c.id||'')||c.livemode!==true)throw httpError(502,'billing_customer_invalid');
  await update({stripe_customer_id:c.id});return c.id;
 }
 async function subs(s,uid,c){
  const page=await s.subscriptions.list({customer:c,status:'all',limit:100});
  if(page.has_more)throw httpError(409,'billing_review_required');
  const owned=page.data.filter(x=>ownedSubscription(x,uid,c,price));
  if(page.data.some(x=>BLOCKING.has(x.status)&&!owned.includes(x)))throw httpError(409,'billing_review_required');
  if(owned.filter(x=>BLOCKING.has(x.status)).length>1)throw httpError(409,'billing_review_required');
  return owned;
 }
 async function paidUntil(s,sub){
  if(!['active','past_due','unpaid'].includes(sub.status))return 0;
  const invoices=await s.invoices.list({subscription:sub.id,status:'paid',limit:12});
  let end=0;
  for(const i of invoices.data){
   if(i.livemode!==true||i.currency!=='usd'||i.amount_paid<150)continue;
   // Old invoices cannot extend access into the future; only inspect candidate periods.
   if(Number(i.period_end||0)<Math.floor(Date.now()/1000)-40*86400)continue;
   const lines=await s.invoices.listLineItems(i.id,{limit:100});
   if(lines.has_more)throw httpError(409,'billing_review_required');
   end=Math.max(end,paidLineEnd(i,lines.data,sub.id,price));
   if(end>Math.floor(Date.now()/1000))break;
  }
  const itemEnd=Number(sub.items?.data?.[0]?.current_period_end||sub.current_period_end||0);
  return itemEnd?Math.min(end,itemEnd):end;
 }
 async function sync(s,uid,row,token,list){
  const all=list||await subs(s,uid,row.stripe_customer_id);
  const current=all.find(x=>BLOCKING.has(x.status))||null;
  let end=0;
  if(current)end=await paidUntil(s,current);
  const premiumUntil=end>Date.now()/1000?iso(end):null;
  // The database checks the lease token inside the same transaction as the upsert.
  const ok=await db('rpc/nevix_billing_reconcile',{method:'POST',body:{p_user_id:uid,p_lock_token:token,p_premium_until:premiumUntil}});
  if(ok!==true)throw httpError(409,'billing_lock_expired');
  const cancelAt=Number(current?.cancel_at||0);
  const periodEnd=Number(current?.items?.data?.[0]?.current_period_end||current?.current_period_end||0);
  const scheduled=Boolean(current&&(current.cancel_at_period_end||cancelAt));
  return {premiumUntil,hasSubscription:Boolean(current),subscriptionStatus:current?.status||'none',cancelScheduled:scheduled,cancelAt:scheduled?iso(cancelAt||periodEnd):null,nextChargeAt:current&&!scheduled&&current.status==='active'?iso(periodEnd):null,canCancel:Boolean(current&&['active','trialing','past_due','unpaid'].includes(current.status)&&!scheduled),canReactivate:Boolean(current&&['active','trialing'].includes(current.status)&&scheduled&&(cancelAt||periodEnd)>Date.now()/1000)};
 }
 async function status(req,res){
  try{
   const u=await user(req),ready=await checkReady();
   if(!ready.key||!ready.database){send(res,200,{available:false,checkoutAvailable:false,portalAvailable:false});return;}
   const row=await rowFor(u.id);
   if(!row?.stripe_customer_id){send(res,200,{available:true,checkoutAvailable:ready.checkoutAvailable,portalAvailable:false,linked:false,hasSubscription:false,premiumUntil:null});return;}
   const s=await stripe();
   const state=await locked(u.id,(r,_update,token)=>sync(s,u.id,r,token));
   send(res,200,{...state,available:true,linked:true,checkoutAvailable:ready.checkoutAvailable&&!state.hasSubscription,portalAvailable:ready.portal});
  }catch(e){fail(res,e,'status');}
 }
 async function checkout(req,res){
  try{
   const u=await user(req);
   if(!(await checkReady(true)).checkoutAvailable)throw httpError(503,'live_checkout_not_ready');
   const s=await stripe();
   const result=await locked(u.id,async(row,update)=>{
    const c=await customer(s,u,row,update);
    if((await subs(s,u.id,c)).some(x=>BLOCKING.has(x.status)))throw httpError(409,'subscription_exists');
    if(row.checkout_session_id){
     const old=await s.checkout.sessions.retrieve(row.checkout_session_id);
     if(old.livemode!==true||idOf(old.customer)!==c||old.client_reference_id!==u.id)throw httpError(409,'billing_review_required');
     if(old.status==='open'&&old.url)return {url:checkoutUrl(old)};
     if(old.status==='complete'){
      if(!SUB.test(idOf(old.subscription)||''))throw httpError(409,'payment_pending');
      const prior=await s.subscriptions.retrieve(idOf(old.subscription));
      if(!ownedSubscription(prior,u.id,c,price)||BLOCKING.has(prior.status))throw httpError(409,'subscription_exists');
     }
     await update({checkout_attempt:null,checkout_expires_at:null,checkout_session_id:null});
    }
    const open=await s.checkout.sessions.list({customer:c,status:'open',limit:100});
    if(open.has_more||open.data.length>1)throw httpError(409,'billing_review_required');
    if(open.data.length===1){
     const prior=open.data[0];
     if(prior.client_reference_id!==u.id||prior.mode!=='subscription')throw httpError(409,'billing_review_required');
     await update({checkout_session_id:prior.id});return {url:checkoutUrl(prior)};
    }
    if(!row.checkout_attempt||Date.parse(row.checkout_expires_at)<=Date.now()){
     await update({checkout_attempt:randomUUID(),checkout_expires_at:new Date(Math.floor(Date.now()/1000)*1000+45*60000).toISOString(),checkout_session_id:null});
    }
    // Replay the same attempt and expiry even after a process restart. Do not
    // regenerate a still-live attempt after a Stripe timeout.
    const session=await s.checkout.sessions.create({
     ui_mode:'hosted_page',mode:'subscription',billing_address_collection:'required',
     phone_number_collection:{enabled:false},automatic_tax:{enabled:true},
     allow_promotion_codes:false,payment_method_collection:'always',submit_type:'auto',
     integration_identifier:'hosted_web_0001',origin_context:'web',
     customer:c,customer_update:{address:'auto'},expires_at:Math.floor(Date.parse(row.checkout_expires_at)/1000),
     success_url:accountPage+'&stripe=success&session_id={CHECKOUT_SESSION_ID}',cancel_url:accountPage+'&stripe=cancel',
     line_items:[{price,quantity:1}],client_reference_id:u.id,metadata:{nevix_app:APP,nevix_user_id:u.id},
     subscription_data:{metadata:{nevix_app:APP,nevix_user_id:u.id}}
    },{idempotencyKey:'nevix-live-checkout-'+u.id+'-'+row.checkout_attempt});
    const url=checkoutUrl(session);
    if(idOf(session.customer)!==c||session.client_reference_id!==u.id)throw httpError(502,'live_session_invalid');
    await update({checkout_session_id:session.id});return {url};
   });
   send(res,200,result);
  }catch(e){fail(res,e,'checkout');}
 }
 function checkoutUrl(s){
  if(s.livemode!==true||!SESSION.test(s.id||'')||!s.url||new URL(s.url).origin!=='https://checkout.stripe.com')throw httpError(502,'live_session_invalid');
  return s.url;
 }
 async function change(req,res,reactivate){
  try{
   const u=await user(req),s=await stripe();
   const state=await locked(u.id,async(row,_update,token)=>{
    if(!row.stripe_customer_id)throw httpError(404,'subscription_not_found');
    const list=await subs(s,u.id,row.stripe_customer_id);
    const sub=list.find(x=>['active','trialing','past_due','unpaid'].includes(x.status));
    if(!sub)throw httpError(404,'subscription_not_found');
    if(reactivate&&!['active','trialing'].includes(sub.status))throw httpError(409,'subscription_not_reactivatable');
    if(reactivate&&!sub.cancel_at_period_end&&sub.cancel_at)throw httpError(409,'subscription_review_required');
    if(!reactivate&&sub.cancel_at&&!sub.cancel_at_period_end)throw httpError(409,'subscription_review_required');
    if(Boolean(sub.cancel_at_period_end)===reactivate){
     await s.subscriptions.update(sub.id,{cancel_at_period_end:!reactivate,proration_behavior:'none'});
    }
    return await sync(s,u.id,row,token);
   });
   send(res,200,{...state,success:true});
  }catch(e){fail(res,e,reactivate?'reactivate':'cancel');}
 }
 async function portal(req,res){
  try{
   const u=await user(req),ready=await checkReady(true);
   if(!ready.portal)throw httpError(503,'billing_portal_not_configured');
   const row=await rowFor(u.id);
   if(!CUSTOMER.test(row?.stripe_customer_id||''))throw httpError(404,'subscription_not_found');
   const s=await stripe();
   const c=await s.customers.retrieve(row.stripe_customer_id);
   if(c.deleted||c.livemode!==true||c.metadata?.nevix_user_id!==u.id||c.metadata?.nevix_app!==APP)throw httpError(403,'billing_customer_invalid');
   const result=await s.billingPortal.sessions.create({customer:c.id,configuration:env.STRIPE_LIVE_PORTAL_CONFIG_ID,return_url:accountPage});
   if(result.livemode!==true||new URL(result.url).origin!=='https://billing.stripe.com')throw httpError(502,'billing_portal_invalid');
   send(res,200,{url:result.url});
  }catch(e){fail(res,e,'portal');}
 }
 async function webhook(req,res){
  if(!keyOK||!signatureOK){send(res,503,{error:'live_webhook_not_configured'});return;}
  const signature=req.headers['stripe-signature'];
  if(typeof signature!=='string'){send(res,400,{error:'signature_required'});return;}
  let event,s;
  try{
   s=await stripe();let length=0;const chunks=[];
   for await(const chunk of req){length+=chunk.length;if(length>262144){send(res,413,{error:'body_too_large'});return;}chunks.push(chunk);}
   event=s.webhooks.constructEvent(Buffer.concat(chunks),signature,secret);
  }catch{send(res,400,{error:'invalid_stripe_signature'});return;}
  if(event.livemode!==true){send(res,400,{error:'live_events_only'});return;}
  if(!EVENTS.has(event.type)){send(res,200,{received:true});return;}
  try{
   const c=idOf(event.data?.object?.customer);
   if(!CUSTOMER.test(c||''))throw httpError(503,'billing_event_customer_missing');
   const rows=await db(accountPath+'?'+eq('stripe_customer_id',c)+'&limit=1');
   if(!rows?.length){send(res,200,{received:true});return;}
   const uid=rows[0].user_id;
   await locked(uid,async(row,_update,token)=>{
    if(row.stripe_customer_id!==c)throw httpError(409,'billing_customer_invalid');
    await sync(s,uid,row,token);
   });
   console.log('NÉVIX Stripe live webhook reconciled: '+event.type);
   send(res,200,{received:true});
  }catch(e){console.error('NÉVIX Stripe live webhook retry: '+safeError(e));send(res,503,{error:'live_reconciliation_retry'});}
 }
 function fail(res,e,where){
  console.warn('NÉVIX Stripe live '+where+' failed: '+safeError(e));
  const status=Number(e?.status);
  send(res,[400,401,403,404,409,503].includes(status)?status:502,{error:typeof e?.code==='string'&&/^[a-z_]+$/.test(e.code)?e.code:'billing_unavailable'});
 }
 return {readiness,status,checkout,cancel:(req,res)=>change(req,res,false),reactivate:(req,res)=>change(req,res,true),portal,webhook};
}
