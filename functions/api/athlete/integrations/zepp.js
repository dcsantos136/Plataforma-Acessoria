import { parseJson, randomToken, reply, requireUser, sameOrigin, setOAuthStateCookie, sha256 } from "../../../_lib/auth.js";
import { pushZeppTrainingWeek, syncZepp, zeppAccess, zeppConfigured, zeppFetch, zeppNow } from "../../../_lib/zepp.js";

export async function onRequestGet({request,env}) {
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return error;
  const configured = zeppConfigured(env);
  if (!configured) return reply({configured:false,connected:false,activities:[]});
  if (new URL(request.url).searchParams.get("connect") === "1") {
    if (new URL(request.url).origin !== env.APP_BASE_URL) {
      return Response.redirect(env.APP_BASE_URL+"/app.html?zepp=origin#integrations",303);
    }
    const state = randomToken(32);
    const now = zeppNow();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM zepp_oauth_states WHERE expires_at<=? OR user_id=?").bind(now,user.user_id),
      env.DB.prepare("INSERT INTO zepp_oauth_states (state_hash,user_id,expires_at) VALUES (?,?,?)").bind(await sha256(state),user.user_id,now+600),
    ]);
    const query = new URLSearchParams({client_id:env.ZEPP_CLIENT_ID,response_type:"code",state,token:'["access","refresh"]'});
    return new Response(null,{status:303,headers:{location:"https://user.zepp.com/oauth2/index.html#/login?"+query,
      "set-cookie":setOAuthStateCookie(request,state),"cache-control":"no-store"}});
  }
  const connection = await env.DB.prepare("SELECT id FROM zepp_connections WHERE user_id=?").bind(user.user_id).first();
  if (!connection) return reply({configured:true,connected:false,activities:[]});
  const {results} = await env.DB.prepare(`SELECT id,started_at,sport,duration_seconds,distance_meters,workout_id
    FROM zepp_activities WHERE connection_id=? AND started_at IS NOT NULL ORDER BY started_at DESC LIMIT 30`).bind(connection.id).all();
  return reply({configured:true,connected:true,activities:results});
}

export async function onRequestPost({request,env}) {
  if (!await sameOrigin(request,env)) return reply({error:"Origem não autorizada."},403);
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return error;
  if (!zeppConfigured(env)) return reply({error:"A integração Zepp aguarda ativação."},503);
  const body = await parseJson(request);
  const connection = await env.DB.prepare("SELECT * FROM zepp_connections WHERE user_id=?").bind(user.user_id).first();
  if (!connection) return reply({error:"Conecte sua conta Zepp primeiro."},409);
  if (body?.action === "sync-workouts") {
    try {
      const result = await pushZeppTrainingWeek(env,connection,user.user_id);
      return reply({ok:true,...result});
    } catch (error) {
      return reply({error:error instanceof Error ? error.message : "Não foi possível enviar os treinos ao Zepp."},502);
    }
  }
  if (body?.action === "sync") {
    try {
      await syncZepp(env,connection.id,1);
      return reply({ok:true});
    } catch { return reply({error:"A autorização Zepp precisa ser renovada. Conecte novamente."},502); }
  }
  if (body?.action !== "disconnect") return reply({error:"Ação inválida."},400);
  try {
    const access = await zeppAccess(env,connection);
    const response = await zeppFetch("https://api-open.zepp.com/users/-/thirdparty/unauthorize",access,
      {method:"POST",headers:{"content-type":"application/json"}});
    if (!response.ok && ![401,404].includes(response.status)) throw new Error();
  } catch { return reply({error:"O Zepp não confirmou a revogação. Você também pode revogar o acesso no app Zepp."},502); }
  await env.DB.prepare("DELETE FROM zepp_connections WHERE id=?").bind(connection.id).run();
  return reply({ok:true});
}
