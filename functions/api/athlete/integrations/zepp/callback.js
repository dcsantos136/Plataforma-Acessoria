import { clearOAuthStateCookie, oauthStateMatches, requireUser, sha256 } from "../../../../_lib/auth.js";
import { sealToken } from "../../../../_lib/wearables.js";
import { zeppCallback, zeppConfigured, zeppNow, zeppFetch, zeppToken } from "../../../../_lib/zepp.js";

export async function onRequestGet({request,env}) {
  const url = new URL(request.url);
  const finish = result => new Response(null,{status:303,headers:{
    location:"/app.html?zepp="+result+"#integrations","set-cookie":clearOAuthStateCookie(request),"cache-control":"no-store",
  }});
  if (!zeppConfigured(env) || url.origin !== env.APP_BASE_URL) return finish("unavailable");
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return finish("session");
  const state = url.searchParams.get("state") || "";
  if (!/^[a-zA-Z0-9_-]{43}$/.test(state) || !oauthStateMatches(request,state)) return finish("invalid");
  const consumed = await env.DB.prepare(`DELETE FROM zepp_oauth_states
    WHERE state_hash=? AND user_id=? AND expires_at>? RETURNING state_hash`).bind(await sha256(state),user.user_id,zeppNow()).first();
  if (!consumed) return finish("invalid");
  if (url.searchParams.has("error")) return finish("cancelled");
  const code = url.searchParams.get("code") || "";
  if (!code || code.length>2048) return finish("failed-code");
  let stage="network";
  try {
    const token = await zeppToken(env,{grant_type:"authorization_code",redirect_uri:zeppCallback(env),code});
    stage="identity";
    if (!token.accountId) {
      const profile=await zeppFetch("https://api-open.zepp.com/users/-/profile",token.access,{headers:{accept:"application/json"}});
      if (!profile.ok) return finish("failed-identity");
      const data=await profile.json();
      token.accountId=String(data.userId ?? data.user_id ?? "");
    }
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(token.accountId)) return finish("failed-identity");
    stage="storage";
    const [access,refresh] = await Promise.all([sealToken(env,token.access),sealToken(env,token.refresh)]);
    stage="save";
    const existing = await env.DB.prepare("SELECT id,zepp_user_id FROM zepp_connections WHERE user_id=?").bind(user.user_id).first();
    if (existing && existing.zepp_user_id !== token.accountId) return finish("different");
    const result = await env.DB.prepare(`INSERT INTO zepp_connections
      (id,user_id,zepp_user_id,access_enc,refresh_enc,expires_at,connected_at) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET expired=0,access_enc=excluded.access_enc,refresh_enc=excluded.refresh_enc,
        expires_at=excluded.expires_at,connected_at=excluded.connected_at WHERE zepp_user_id=excluded.zepp_user_id
        AND NOT EXISTS (SELECT 1 FROM zepp_connections c WHERE c.zepp_user_id=excluded.zepp_user_id AND c.user_id<>excluded.user_id)`)
      .bind(crypto.randomUUID(),user.user_id,token.accountId,access,refresh,token.expires,zeppNow()).run();
    return finish(result.meta.changes ? "connected" : "different");
  } catch (err) {
    if (stage==="save" && /UNIQUE constraint failed: zepp_connections.zepp_user_id/.test(err.message)) return finish("different");
    if (stage==="network" && err.stage) stage=err.stage;
    return finish("failed-"+stage);
  }
}
