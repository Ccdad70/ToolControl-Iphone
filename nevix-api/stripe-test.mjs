// NÉVIX test billing. Stripe is the authoritative sandbox subscription store.
// No sandbox event writes to nevix_entitlements or enables real Premium.
const APP='nevix_tv_test';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const sid=/^cs_test_[A-Za-z0-9_]+$/;
const subid=/^sub_[A-Za-z0-9]+$/;
export function matchesPrice(p,id){
 return p?.id===id&&p.livemode===false&&p.active===true&&p.currency==='usd'&&p.unit_amount===150&&p.recurring?.interval==='month'&&p.recurring?.interval_count===1;
}
export function testSubscriptionState(s,user,price,now=Date.now()){
 if(s?.livemode!==false||s.metadata?.nevix_app!==APP||s.metadata?.nevix_user_id!==user)return null;
 const items=s.items?.data||[];
 if(items.length!==1||items[0].price?.id!==price||items[0].quantity!==1)return null;
 const end=Number(items[0].current_period_end||s.current_period_end||0)*1000;
 const invoice=s.latest_invoice;
 const paid=s.status==='active'&&invoice?.status==='paid'&&invoice.livemode===false&&invoice.currency==='usd'&&invoice.amount_paid>=150&&end>now;
 return {status:paid?'active_test':'not_active',premiumUntil:paid?new Date(end).toISOString():null};
}
export function createTestBilling({origin,authConfig,authorize,send,env=process.env}){
 let stripePromise,priceCheck,priceCheckedAt=0;
 function config(){
  const key=String(env.STRIPE_SECRET_KEY||'').trim(),price=String(env.STRIPE_PRICE_ID||'').trim();
  const success=String(env.STRIPE_SUCCESS_URL||''),cancel=String(env.STRIPE_CANCEL_URL||'');
  const okUrl=x=>{try{return new URL(x).origin===origin;}catch{return false;}};
  if(env.STRIPE_TEST_CHECKOUT_ENABLED!=='true'||!/^sk_test_[A-Za-z0-9]+$/.test(key)||!/^price_[A-Za-z0-9]+$/.test(price)||!okUrl(success)||!okUrl(cancel)||!success.includes('{CHECKOUT_SESSION_ID}'))return null;
  return {key,price,success,cancel};
 }
 async function client(c){
  if(!stripePromise)stripePromise=import('stripe').then(({default:Stripe})=>new Stripe(c.key,{timeout:12000,maxNetworkRetries:1})).catch(e=>{stripePromise=null;throw e;});
  return stripePromise;
 }
 async function checkPrice(stripe,c){
  if(priceCheck&&Date.now()-priceCheckedAt<300000)return priceCheck;
  const p=await stripe.prices.retrieve(c.price);
  priceCheck=matchesPrice(p,c.price);priceCheckedAt=Date.now();return priceCheck;
 }
 async function user(req){
  const access=await authorize(req.headers.authorization,authConfig);
  if(access!==200)return {access};
  const token=req.headers.authorization;
  try{
   const r=await fetch(authConfig.supabaseUrl+'/auth/v1/user',{headers:{apikey:authConfig.publishableKey,Authorization:token,Accept:'application/json'},signal:AbortSignal.timeout(8000)});
   if(!r.ok)return {access:r.status===401||r.status===403?401:503};
   const u=await r.json();
   if(!uuid.test(u.id||'')||!u.email_confirmed_at||u.is_anonymous)return {access:403};
   return {access:200,id:u.id};
  }catch{return {access:503};}
 }
 async function findSubs(stripe,id,price){
  const result=await stripe.subscriptions.search({query:"metadata['nevix_app']:'"+APP+"' AND metadata['nevix_user_id']:'"+id+"'",limit:30});
  const relevant=result.data.filter(s=>s.livemode===false&&s.metadata?.nevix_app===APP&&s.metadata?.nevix_user_id===id&&s.items?.data?.some(i=>i.price?.id===price));
  return {data:relevant,more:result.has_more};
 }
 async function stateFor(stripe,s,id,price){
  const fresh=await stripe.subscriptions.retrieve(s.id,{expand:['latest_invoice']});
  return testSubscriptionState(fresh,id,price);
 }
 async function readiness(){
  const c=config();if(!c){console.log('NÉVIX Stripe sandbox readiness: configuration_missing');return;}
  try{
   const stripe=await client(c);const valid=await checkPrice(stripe,c);
   console.log('NÉVIX Stripe sandbox readiness: '+(valid?'price_verified_usd_150_monthly':'price_mismatch')+' webhook_configured='+/^whsec_/.test(env.STRIPE_WEBHOOK_SECRET||''));
  }catch(e){console.error('NÉVIX Stripe sandbox readiness: provider_error '+String(e?.type||e?.name||'Error'));}
 }
 async function checkout(req,res){
  const u=await user(req);if(u.access!==200){send(res,u.access,{error:'subscriber_access_required'});return;}
  const c=config();if(!c){send(res,503,{error:'stripe_test_not_configured'});return;}
  try{
   const stripe=await client(c);
   if(!await checkPrice(stripe,c)){send(res,503,{error:'stripe_test_price_mismatch'});return;}
   const existing=await findSubs(stripe,u.id,c.price);
   if(existing.more||existing.data.some(s=>['active','trialing','past_due','unpaid','incomplete','paused'].includes(s.status))){send(res,409,{error:'stripe_test_subscription_exists'});return;}
   // Short time-window idempotency prevents duplicate sessions from repeated taps.
   // A durable one-subscription-per-account lock is still required before live use.
   const session=await stripe.checkout.sessions.create({
    ui_mode:'hosted_page',mode:'subscription',billing_address_collection:'auto',
    phone_number_collection:{enabled:false},automatic_tax:{enabled:false},
    allow_promotion_codes:false,payment_method_collection:'always',submit_type:'auto',
    integration_identifier:'hosted_web_0001',origin_context:'web',
    success_url:c.success,cancel_url:c.cancel,line_items:[{price:c.price,quantity:1}],
    client_reference_id:u.id,subscription_data:{metadata:{nevix_app:APP,nevix_user_id:u.id}}
   },{idempotencyKey:'nevix-test-'+u.id+'-'+c.price+'-'+Math.floor(Date.now()/1800000)});
   if(session.livemode!==false||!session.url||!sid.test(session.id||'')||new URL(session.url).origin!=='https://checkout.stripe.com'){send(res,502,{error:'stripe_test_session_invalid'});return;}
   send(res,200,{url:session.url});
  }catch(e){console.error('NÉVIX Stripe test checkout failed: '+String(e?.type||e?.name||'Error'));send(res,502,{error:'stripe_checkout_unavailable'});}
 }
 async function status(req,res,url){
  const u=await user(req);if(u.access!==200){send(res,u.access,{error:'subscriber_access_required'});return;}
  const c=config();if(!c){send(res,200,{status:'disabled'});return;}
  const id=url.searchParams.get('session_id');
  if(id&&!sid.test(id)){send(res,400,{error:'invalid_session'});return;}
  try{
   const stripe=await client(c);
   if(id){
    const s=await stripe.checkout.sessions.retrieve(id);
    if(s.livemode!==false||s.client_reference_id!==u.id||s.mode!=='subscription'){send(res,404,{error:'session_not_found'});return;}
    if(s.status!=='complete'||s.payment_status!=='paid'||!subid.test(s.subscription||'')){send(res,200,{status:'pending'});return;}
    const state=await stateFor(stripe,{id:s.subscription},u.id,c.price);
    send(res,200,state||{status:'not_active'});return;
   }
   const result=await findSubs(stripe,u.id,c.price);
   for(const s of result.data.filter(s=>s.status==='active')){
    const state=await stateFor(stripe,s,u.id,c.price);
    if(state?.status==='active_test'){send(res,200,state);return;}
   }
   send(res,200,{status:'not_active'});
  }catch(e){console.error('NÉVIX Stripe test status failed: '+String(e?.type||e?.name||'Error'));send(res,502,{error:'stripe_status_unavailable'});}
 }
 async function webhook(req,res){
  const c=config(),secret=String(env.STRIPE_WEBHOOK_SECRET||'').trim();
  if(!c||!/^whsec_[A-Za-z0-9]+$/.test(secret)){send(res,503,{error:'stripe_webhook_not_configured'});return;}
  const signature=req.headers['stripe-signature'];
  if(typeof signature!=='string'){send(res,400,{error:'signature_required'});return;}
  let event,stripe;
  try{
   stripe=await client(c);
   let length=0;const chunks=[];
   for await(const chunk of req){length+=chunk.length;if(length>262144){send(res,413,{error:'body_too_large'});return;}chunks.push(chunk);}
   event=stripe.webhooks.constructEvent(Buffer.concat(chunks),signature,secret);
   if(event.livemode!==false){send(res,400,{error:'test_events_only'});return;}
  }catch{send(res,400,{error:'invalid_stripe_signature'});return;}
  try{
   const o=event.data.object;
   let id=null;
   if(['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed'].includes(event.type))id=o.subscription;
   else if(['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'].includes(event.type))id=o.id;
   else if(['invoice.paid','invoice.payment_failed'].includes(event.type))id=o.parent?.subscription_details?.subscription||o.subscription;
   if(subid.test(id||'')){
    const fresh=await stripe.subscriptions.retrieve(id,{expand:['latest_invoice']});
    const uid=fresh.metadata?.nevix_user_id;
    if(uuid.test(uid||'')){
     const state=testSubscriptionState(fresh,uid,c.price);
     if(state)console.log('NÉVIX Stripe signed test event: '+event.type+' status='+state.status);
    }
   }
   // Read-only reconciliation against Stripe is naturally replay-safe; no real entitlements are written.
   send(res,200,{received:true});
  }catch(e){console.error('NÉVIX Stripe webhook reconciliation failed: '+String(e?.type||e?.name||'Error'));send(res,502,{error:'stripe_reconcile_failed'});}
 }
 return {checkout,status,webhook,readiness};
}
