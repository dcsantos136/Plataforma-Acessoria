import { clearOAuthStateCookie, oauthStateMatches, requireUser, sha256 } from "../../../../_lib/auth.js";
import { sealToken } from "../../../../_lib/wearables.js";
import { polarConfigured, polarExchange, polarNow, registerPolarUser } from "../../../../_lib/polar.js";

export async function onRequestGet({request,env}) {
  const url = new URL(request.url);
  const finish = result => new Response(null,{status:303,headers:{
    location:"/app.html?polar="+result+"#integrations",
    "set-cookie":clearOAuthStateCookie(request),"cache-control":"no-store",
  }});
  if (!polarConfigured(env) || url.origin !== env.APP_BASE_URL) return finish("unavailable");
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return finish("session");
  const state = url.searchParams.get("state") || "";
  if (!/^[a-zA-Z0-9_-]{43}$/.test(state) || !oauthStateMatches(request,state)) return finish("invalid");
  const consumed = await env.DB.prepare(`DELETE FROM polar_oauth_states
    WHERE state_hash=? AND user_id=? AND expires_at>? RETURNING state_hash`)
    .bind(await sha256(state),user.user_id,polarNow()).first();
  if (!consumed) return finish("invalid");
  if (url.searchParams.has("error")) return finish("cancelled");
  const code = url.searchParams.get("code") || "";
  if (!code || code.length > 2048) return finish("failed");
  let stage = "token";
  try {
    const token = await polarExchange(env,code);
    stage = "storage";
    const existing = await env.DB.prepare("SELECT user_id,account FROM polar_connections WHERE user_id=? OR account=?")
      .bind(user.user_id,token.account).all();
    if (existing.results.some(c => c.user_id !== user.user_id || c.account !== token.account)) return finish("different");
    const memberId = await sha256("vetra:polar:" + user.user_id);
    const access = await sealToken(env,token.access);
    stage = "registration";
    await registerPolarUser(token,memberId);
    stage = "storage";
    const result = await env.DB.prepare(`INSERT INTO polar_connections(user_id,account,access_enc,expires_at)
      SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM polar_connections WHERE account=? AND user_id<>?)
      ON CONFLICT(user_id) DO UPDATE SET access_enc=excluded.access_enc,expires_at=excluded.expires_at,expired=0
      WHERE account=excluded.account`).bind(user.user_id,token.account,access,token.expiresAt,token.account,user.user_id).run();
    return finish(result.meta.changes ? "connected" : "different");
  } catch (failure) {
    return finish("failed-" + stage + (failure.polarCode ? "-" + failure.polarCode : ""));
  }
}
