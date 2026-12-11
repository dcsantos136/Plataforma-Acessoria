import { parseJson, randomToken, reply, requireUser, sameOrigin, setOAuthStateCookie, sha256 } from "../../../_lib/auth.js";
import { openToken } from "../../../_lib/wearables.js";
import { polarConfigured, polarFetch, polarNow, polarRedirect, syncPolar } from "../../../_lib/polar.js";

export async function onRequestGet({ request, env }) {
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return error;
  if (!polarConfigured(env)) return reply({configured:false,connected:false,activities:[]});
  const url = new URL(request.url);
  if (url.searchParams.get("connect") === "1") {
    if (url.origin !== env.APP_BASE_URL) {
      return Response.redirect(env.APP_BASE_URL + "/app.html?polar=origin#integrations",303);
    }
    const state = randomToken(32);
    await env.DB.prepare(`INSERT INTO polar_oauth_states(user_id,state_hash,expires_at) VALUES (?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET state_hash=excluded.state_hash,expires_at=excluded.expires_at`)
      .bind(user.user_id,await sha256(state),polarNow()+600).run();
    const query = new URLSearchParams({client_id:env.POLAR_CLIENT_ID,response_type:"code",
      redirect_uri:polarRedirect(env),scope:"accesslink.read_all",state});
    return new Response(null,{status:303,headers:{location:"https://flow.polar.com/oauth2/authorization?"+query,
      "set-cookie":setOAuthStateCookie(request,state),"cache-control":"no-store"}});
  }
  const connection = await env.DB.prepare("SELECT account,expires_at,expired,last_sync_at FROM polar_connections WHERE user_id=?")
    .bind(user.user_id).first();
  if (!connection) return reply({configured:true,connected:false,activities:[]});
  const expired = Boolean(connection.expired || connection.expires_at <= polarNow());
  const rows = expired ? [] : (await env.DB.prepare(`SELECT 'polar' AS provider,a.id,a.title,a.started_at,a.duration_seconds,a.distance_meters
    FROM polar_activities a JOIN polar_connections c ON c.account=a.account
    WHERE c.user_id=? AND c.expired=0 AND c.expires_at>? ORDER BY a.started_at DESC,a.id DESC LIMIT 5`)
    .bind(user.user_id,polarNow()).all()).results;
  return reply({configured:true,connected:true,expired,lastSyncAt:connection.last_sync_at,activities:rows || []});
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request,env)) return reply({error:"Origem não autorizada."},403);
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return error;
  const action = (await parseJson(request))?.action;
  if (!["sync","disconnect"].includes(action)) return reply({error:"Ação inválida."},400);
  if (!polarConfigured(env)) return reply({error:"Conexão Polar indisponível."},503);
  const connection = await env.DB.prepare("SELECT * FROM polar_connections WHERE user_id=?")
    .bind(user.user_id).first();
  if (!connection) return reply({error:"Conecte sua conta Polar Flow."},409);
  const owner = [connection.user_id,connection.account,connection.access_enc];
  try {
    if (action === "sync") {
      if (connection.expired || connection.expires_at <= polarNow() || (await syncPolar(env,connection)).expired) {
        await env.DB.prepare("UPDATE polar_connections SET expired=1 WHERE user_id=? AND account=? AND access_enc=?")
          .bind(...owner).run();
        return reply({error:"Renove a autorização do Polar Flow."},409);
      }
      return reply({ok:true});
    }
    const response = await polarFetch("users/" + connection.account,await openToken(env,connection.access_enc),"DELETE");
    if (!response.ok && response.status !== 404) {
      return reply({error:"A Polar não confirmou a revogação. Se o acesso expirou, revogue a Vetra no Polar Flow ou renove a autorização."},502);
    }
    await env.DB.prepare("DELETE FROM polar_connections WHERE user_id=? AND account=? AND access_enc=?")
      .bind(...owner).run();
    return reply({ok:true});
  } catch {
    return reply({error:"Não foi possível consultar o Polar Flow. Tente novamente."},502);
  }
}
