import { openToken, sealToken } from "./wearables.js";
import { readWorkoutFile } from "../../assets/workout-files.js";

const API = "https://api-open.zepp.com";
export const zeppNow = () => Math.floor(Date.now()/1000);
export const zeppConfigured = env => Boolean(env.ZEPP_CLIENT_ID && env.ZEPP_CLIENT_SECRET &&
  /^[a-zA-Z0-9_-]{32,128}$/.test(env.ZEPP_WEBHOOK_KEY || "") && env.WEARABLES_ENCRYPTION_KEY);
export const zeppCallback = env => env.APP_BASE_URL + "/api/athlete/integrations/zepp/callback";

export async function zeppToken(env, fields, refresh) {
  const headers = { accept:"application/json", "content-type":"application/x-www-form-urlencoded" };
  if (refresh) headers.authorization = "Bearer " + refresh;
  const response = await fetch("https://auth.zepp.com/v2/oauth2/" + (refresh ? "refresh_token" : "access_token"), {
    method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),headers,
    body:new URLSearchParams({client_id:env.ZEPP_CLIENT_ID,client_secret:env.ZEPP_CLIENT_SECRET,...fields}),
  });
  if (!response.ok) throw new Error("Falha na autorização Zepp.");
  const data = await response.json();
  const expires = Number(data.expires_in);
  if (typeof data.access_token !== "string" || !data.access_token || !Number.isFinite(expires) || expires <= 0 ||
      (!refresh && (typeof data.refresh_token !== "string" || !data.refresh_token))) throw new Error("Resposta de autorização Zepp inválida.");
  return { access:data.access_token, refresh:data.refresh_token || refresh, expires:zeppNow()+Math.floor(expires), accountId:String(data.user_id ?? "") };
}

export async function zeppAccess(env, connection, force = false) {
  if (!force && connection.expires_at > zeppNow()+60) return openToken(env,connection.access_enc);
  const previous = await openToken(env,connection.refresh_enc);
  const token = await zeppToken(env,{grant_type:"refresh_token",refresh_token:previous},previous);
  const [access, refresh] = await Promise.all([sealToken(env,token.access),sealToken(env,token.refresh)]);
  const updated = await env.DB.prepare(`UPDATE zepp_connections SET access_enc=?,refresh_enc=?,expires_at=?
    WHERE id=? AND refresh_enc=?`).bind(access,refresh,token.expires,connection.id,connection.refresh_enc).run();
  if (updated.meta.changes) return token.access;
  const latest = await env.DB.prepare("SELECT access_enc FROM zepp_connections WHERE id=?").bind(connection.id).first();
  if (!latest) throw new Error("A conexão Zepp foi encerrada.");
  return openToken(env,latest.access_enc);
}

export const zeppFetch = (url, access, options = {}) => fetch(url,{
  ...options,headers:{...options.headers,authorization:"Bearer "+access},redirect:"error",
  signal:AbortSignal.timeout(options.method === "POST" ? 12000 : 60000),
});

export function zeppPullUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.origin === API && !url.username && !url.password && !url.hash &&
        url.pathname === "/api/activity/file" && url.searchParams.get("id") && url.searchParams.get("token")) return value;
  } catch { return null; }
  return null;
}

export async function readLimited(request, maxBytes) {
  if (Number(request.headers.get("content-length")) > maxBytes || !request.body) throw new Error("Conteúdo Zepp inválido.");
  const reader = request.body.getReader();
  const parts = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error("Conteúdo Zepp acima do limite.");
      }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  return new Blob(parts);
}

export async function receiveZeppEvents(env, events) {
  const now = zeppNow();
  const statements = [];
  const connections = new Set();
  for (const event of events) {
    if (!event || typeof event !== "object") continue;
    if (event.eventType === "authorizationChange" && event.changeType === "delete" &&
        typeof event.userId === "string" && Number.isSafeInteger(event.eventTime)) {
      statements.push(env.DB.prepare("DELETE FROM zepp_connections WHERE zepp_user_id=? AND connected_at<=?")
        .bind(event.userId,Math.floor(event.eventTime/1000)));
      continue;
    }
    if (!Array.isArray(event.activityFiles)) continue;
    for (const item of event.activityFiles) {
      const url = zeppPullUrl(item?.callbackURL);
      if (!url || item.fileType !== "FIT" || typeof item.userId !== "string" ||
          typeof item.summaryId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(item.summaryId)) continue;
      const connection = await env.DB.prepare("SELECT id FROM zepp_connections WHERE zepp_user_id=?").bind(item.userId).first();
      if (!connection) continue;
      statements.push(env.DB.prepare(`INSERT INTO zepp_activities (id,connection_id,summary_id,pull_enc,received_at)
        SELECT ?,id,?,?,? FROM zepp_connections WHERE id=?
        ON CONFLICT(connection_id,summary_id) DO UPDATE SET pull_enc=excluded.pull_enc,received_at=excluded.received_at,
        attempts=0,lease_until=0,lease_id=NULL
        WHERE zepp_activities.started_at IS NULL AND zepp_activities.lease_until<=?
        AND (zepp_activities.pull_enc IS NULL OR zepp_activities.received_at<?)`)
        .bind(crypto.randomUUID(),item.summaryId,await sealToken(env,url),now,connection.id,now,now-86400));
      connections.add(connection.id);
    }
  }
  if (statements.length) await env.DB.batch(statements);
  return [...connections];
}

export async function syncZepp(env, connectionId, limit = 5) {
  const db = env.DB;
  const connection = await db.prepare("SELECT * FROM zepp_connections WHERE id=?").bind(connectionId).first();
  if (!connection) return;
  let access;
  for (let i=0;i<limit;i++) {
    const now = zeppNow();
    if (!access) {
      const pending = await db.prepare(`SELECT 1 FROM zepp_activities
        WHERE connection_id=? AND pull_enc IS NOT NULL AND lease_until<=? AND received_at>?`).bind(connectionId,now,now-86400).first();
      if (!pending) return;
      access = await zeppAccess(env,connection);
    }
    const lease = crypto.randomUUID();
    const event = await db.prepare(`UPDATE zepp_activities SET lease_until=?,lease_id=?,attempts=attempts+1
      WHERE id=(SELECT id FROM zepp_activities WHERE connection_id=? AND pull_enc IS NOT NULL
        AND lease_until<=? AND received_at>? ORDER BY received_at LIMIT 1)
      RETURNING id,pull_enc,attempts`).bind(now+120,lease,connectionId,now,now-86400).first();
    if (!event) return;

    let discard = false;
    try {
      const url = zeppPullUrl(await openToken(env,event.pull_enc));
      if (!url) { discard = true; throw new Error("URL Zepp inválida."); }
      let response = await zeppFetch(url,access,{headers:{accept:"application/octet-stream"}});
      if (response.status === 401) {
        access = await zeppAccess(env,connection,true);
        response = await zeppFetch(url,access,{headers:{accept:"application/octet-stream"}});
      }
      if (!response.ok) {
        discard = [400,404,410].includes(response.status);
        throw new Error("Zepp não conseguiu entregar a atividade.");
      }
      discard = true; // Zepp's successful download consumes the single-use URL.
      const fit = await readLimited(response,12*1024*1024);
      const summary = await readWorkoutFile(new File([fit],"zepp.fit"));
      await db.prepare(`UPDATE zepp_activities SET started_at=?,sport=?,duration_seconds=?,distance_meters=?,
        pull_enc=NULL,lease_id=NULL,lease_until=0 WHERE id=? AND lease_id=?`)
        .bind(summary.startedAt,summary.sport,summary.durationSeconds,summary.distanceMeters,event.id,lease).run();
    } catch {
      const retry = Math.min(3600,15*2**Math.min(event.attempts,8));
      await db.prepare(`UPDATE zepp_activities SET pull_enc=CASE WHEN ? THEN NULL ELSE pull_enc END,
        lease_id=NULL,lease_until=? WHERE id=? AND lease_id=?`).bind(Number(discard),zeppNow()+retry,event.id,lease).run();
    }
  }
}
