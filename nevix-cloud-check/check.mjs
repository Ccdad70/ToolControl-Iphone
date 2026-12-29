import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const project = 'nevix-tv-ea0af';
const base = 'https://identitytoolkit.googleapis.com/v1/';
const must = (condition, step) => { if (!condition) throw new Error(step); };
const tokenProject = (token, uid) => {
  try {
    const t = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return t.aud === project && t.iss === 'https://securetoken.google.com/' + project && t.sub === uid;
  } catch { return false; }
};
async function readResponse(response) {
  try { return await response.json(); } catch { return {}; }
}
export async function run({ key, fetcher = fetch, email, password }) {
  const record = [];
  const emit = label => { record.push(label); console.log('NEVIX_QA PASS ' + label); };
  must(typeof key === 'string' && /^AIza[A-Za-z0-9_-]{20,}$/.test(key), 'missing_or_invalid_public_web_config');
  must(/^nevix-qa-[a-f0-9]{24}@example\.com$/.test(email), 'synthetic_email_required');
  must(typeof password === 'string' && password.length >= 24, 'synthetic_password_required');
  const call = async (method, body) => {
    const response = await fetcher(base + 'accounts:' + method + '?key=' + encodeURIComponent(key), {
      method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000)
    });
    return {status: response.status, ok: response.ok, data: await readResponse(response)};
  };
  const credentials = {email, password, returnSecureToken:true};
  let cleanupToken, uid;
  try {
    const signup = await call('signUp', credentials);
    must(signup.ok && typeof signup.data.idToken === 'string' && typeof signup.data.localId === 'string', 'sign_up_failed_' + signup.status);
    cleanupToken = signup.data.idToken; uid = signup.data.localId;
    must(tokenProject(cleanupToken, uid) && signup.data.email === email, 'unexpected_project_or_user');
    emit('Registro real en Firebase');
    const signIn = await call('signInWithPassword', credentials);
    must(signIn.ok && signIn.data.localId === uid && tokenProject(signIn.data.idToken, uid), 'sign_in_failed_' + signIn.status);
    cleanupToken = signIn.data.idToken;
    emit('Inicio de sesión del mismo usuario');
    const duplicate = await call('signUp', credentials);
    must(!duplicate.ok && duplicate.data?.error?.message === 'EMAIL_EXISTS', 'duplicate_email_not_rejected');
    emit('Correo duplicado rechazado');
    const wrong = await call('signInWithPassword', {...credentials,password:password+'Wrong'});
    must(!wrong.ok && wrong.status === 400, 'wrong_password_not_rejected');
    emit('Contraseña incorrecta rechazada');
    const lookup = await call('lookup', {idToken: cleanupToken});
    must(lookup.ok && lookup.data?.users?.length === 1 && lookup.data.users[0].localId === uid && lookup.data.users[0].emailVerified === false, 'lookup_failed_or_unexpected_verified_email');
    emit('La cuenta nueva figura sin correo verificado');
    const url = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents/preview_nevix_profiles/' + encodeURIComponent(uid);
    const anonymous = await fetcher(url, {signal:AbortSignal.timeout(20000)});
    const anonymousData = await readResponse(anonymous);
    must(anonymous.status === 403 && anonymousData?.error?.status === 'PERMISSION_DENIED', 'anonymous_firestore_read_not_denied');
    emit('Firestore rechaza lectura anónima');
    const auth = await fetcher(url, {headers:{Authorization:'Bearer '+cleanupToken},signal:AbortSignal.timeout(20000)});
    const authData = await readResponse(auth);
    must(auth.status === 403 && authData?.error?.status === 'PERMISSION_DENIED', 'unverified_firestore_read_not_denied');
    emit('Firestore rechaza lectura de usuario sin verificar');
  } finally {
    if (cleanupToken && uid && tokenProject(cleanupToken, uid)) {
      const deleted = await call('delete', {idToken: cleanupToken});
      must(deleted.ok, 'synthetic_user_cleanup_failed_' + deleted.status);
      emit('Cuenta temporal eliminada');
    }
  }
  return [...record];
}
async function main(){
  const email = 'nevix-qa-' + randomBytes(12).toString('hex') + '@example.com';
  const password = randomBytes(32).toString('base64url') + 'Aa1!';
  const key = process.env.NEVIX_TEST_WEB_API_KEY;
  try {
    const checks = await run({key,email,password});
    const out = join(dirname(fileURLToPath(import.meta.url)), 'dist');
    await mkdir(out,{recursive:true});
    const rows = checks.map(label=>'<li>'+label+' — correcto</li>').join('');
    const stamp = new Date().toISOString();
    await writeFile(join(out,'index.html'), '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>NÉVIX TV | Verificación</title><style>body{background:#101721;color:#edf2f7;font:16px system-ui,sans-serif;margin:0;padding:24px}main{max-width:650px;margin:48px auto;background:#1b2633;padding:32px;border-radius:18px}h1{color:#fff}li{padding:7px 0;color:#9fe6b6}p{line-height:1.55}small{color:#b7c5d5}</style></head><body><main><h1>NÉVIX TV</h1><h2>Verificación de Firebase desde Render</h2><p>Proyecto <code>'+project+'</code></p><ul>'+rows+'</ul><small>Fecha UTC: '+stamp+'</small><p>Prueba aislada de autenticación; no se modificaron la web pública, el catálogo, usuarios existentes, suscripciones ni la base de datos. No verifica la entrega de correos ni el registro de perfiles de producción.</p></main></body></html>');
    console.log('NEVIX_QA COMPLETE ' + checks.length + ' checks');
  } catch(error) {
    const safe = typeof error?.message === 'string' && /^[a-z0-9_]+$/.test(error.message) ? error.message : 'network_or_unexpected_error';
    console.error('NEVIX_QA FAIL '+safe+'; temporary test email: '+email);
    process.exitCode=1;
  }
}
if (process.argv[1] && fileURLToPath(import.meta.url)===process.argv[1]) await main();
