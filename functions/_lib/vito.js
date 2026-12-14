import { sha256 } from './auth.js';

export async function vitoFetch(env,user,feature,model,url,options) {
  const now = Date.now(), id = crypto.randomUUID(), db = env.DB;
  const day = new Date(now).toLocaleDateString('en-CA',{timeZone:'America/Los_Angeles'});
  const actor = await sha256(user.user_id + day);
  const key = await sha256(actor + options.body);
  const log = fields => console.info('vito', {id,feature,model,ms:Date.now()-now,retries:0,...fields});
  await db.prepare('DELETE FROM vito_calls WHERE started<?').bind(now-172800000).run();
  const slot = await db.prepare(`INSERT INTO vito_calls(id,actor,fingerprint,day,started)
    SELECT ?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM vito_calls WHERE (blocked_until>? AND (day=? OR blocked_until-started<86400000))
      OR (fingerprint=? AND started>?) OR (actor=? AND started>?))
    AND (SELECT count(*) FROM vito_calls WHERE started>?)<5
    AND (SELECT count(*) FROM vito_calls WHERE day=?)<20`)
    .bind(id,actor,key,day,now,now,day,key,now-24000,actor,now-2000,now-60000,day).run();
  if (!slot.meta.changes) {
    log({calls:0,status:429,reason:'local_guard'});
    return Response.json({error:{status:'LOCAL_LIMIT'}},{status:429});
  }
  let response;
  try { response = await fetch(url,options); }
  catch (e) { log({calls:1,status:0,reason:e.name}); throw e; }
  const result = await response.clone().json().catch(()=>({}));
  const u = result?.usageMetadata;
  const daily = response.status===429 && /perday|per.day|daily/i.test(JSON.stringify(result?.error));
  log({calls:1,status:response.status,reason:daily?'daily':result?.error?.status,
    input:u?.promptTokenCount,output:u?.candidatesTokenCount,thinking:u?.thoughtsTokenCount,
    cached:u?.cachedContentTokenCount,total:u?.totalTokenCount});
  if(response.status===429 || response.status>=500) {
    if(daily) await db.prepare('UPDATE vito_calls SET blocked_until=? WHERE id=?')
      .bind(now+86400000,id).run();
    else await db.prepare('UPDATE vito_calls SET blocked_until=? WHERE id=?')
      .bind(now+Math.max(30000,Number(response.headers.get('retry-after'))*1000||0)+Math.random()*5000,id).run();
  }
  return response;
}
