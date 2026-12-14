import {ensureFitSchema} from "../../../_lib/zepp-fit.js";
import { parseJson, randomToken, reply, requireUser, sameOrigin, setOAuthStateCookie, sha256 } from "../../../_lib/auth.js";
import { syncZepp, zeppAccess, zeppConfigured, zeppFitEnabled, zeppFetch, zeppNow } from "../../../_lib/zepp.js";

import { panelToday, shiftPanelDate } from "../../../_lib/panel.js";

// Hoje e os seis dias anteriores, desde a meia-noite de Brasília.
export function zeppWindow(now=zeppNow()){
  const first=shiftPanelDate(panelToday(new Date(now*1000)),-6);
  return {start:Date.parse(first+"T00:00:00-03:00")/1000,end:now};
}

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
  const connection = await env.DB.prepare("SELECT id,expired,last_sync_at FROM zepp_connections WHERE user_id=?").bind(user.user_id).first();
  if (!connection) return reply({configured:true,connected:false,activities:[]});
  await ensureFitSchema(env.DB);
  const {start,end}=zeppWindow();
  const {results} = await env.DB.prepare(`SELECT 'zepp' AS provider,id,started_at,sport,duration_seconds,distance_meters,workout_id,
    (SELECT summary FROM zepp_fit_data WHERE activity_id=zepp_activities.id AND part=0) AS fit_summary
    FROM zepp_activities WHERE connection_id=? AND started_at BETWEEN ? AND ? ORDER BY started_at DESC,id DESC`).bind(connection.id,new Date(start*1000).toISOString(),new Date(end*1000+999).toISOString()).all();
  const latest=await env.DB.prepare("SELECT MAX(received_at) AS received FROM zepp_activities WHERE connection_id=? AND started_at IS NOT NULL").bind(connection.id).first();
  const time=Math.max(Date.parse(connection.last_sync_at)||0,1000*Number(latest?.received||0));
  return reply({configured:true,connected:true,fitEnabled:zeppFitEnabled(env),expired:!!connection.expired,lastSyncAt:time?new Date(time).toISOString():null,activities:connection.expired?[]:results.map(({fit_summary,...a})=>({...a,fit:fit_summary?JSON.parse(fit_summary):null}))});
}

export async function onRequestPost({request,env}) {
  if (!await sameOrigin(request,env)) return reply({error:"Origem não autorizada."},403);
  const {user,error} = await requireUser(request,env,"atleta");
  if (error) return error;
  if (!zeppConfigured(env)) return reply({error:"A integração Zepp aguarda ativação."},503);
  const body = await parseJson(request);
  const connection = await env.DB.prepare("SELECT * FROM zepp_connections WHERE user_id=?").bind(user.user_id).first();
  if (!connection) return reply({error:"Conecte sua conta Zepp primeiro."},409);
  if (connection.expired && body?.action!=="disconnect") return reply({error:"Renove a autorização do Zepp."},409);
  if (body?.action === "sync-workouts") return reply({error:"O atleta não pode enviar prescrições."},403);
  if (body?.action === "sync") {
    if(!zeppFitEnabled(env))return reply({error:"Recebimento de atividades do Zepp ainda não configurado na Vetra."},403);
    try {
      await syncZepp(env,connection.id,5,true);
      const {start,end}=zeppWindow();
      const query=new URLSearchParams({summaryStartTimeInSeconds:start,summaryEndTimeInSeconds:end});
      const url="https://api-open.zepp.com/wellness-api/rest/backfill/activities?"+query;
      const current=await env.DB.prepare("SELECT * FROM zepp_connections WHERE id=? AND user_id=?").bind(connection.id,user.user_id).first();
      if(!current)return reply({error:"Conta desconectada."},409);
      let response=await zeppFetch(url,await zeppAccess(env,current));
      if(response.status===401)response=await zeppFetch(url,await zeppAccess(env,current,true));
      if(response.status===401)throw Object.assign(new Error(),{expired:true});
      if(response.status===403)return reply({error:"O Zepp não autorizou o histórico de atividades."},403);
      if(response.status===429)return reply({error:"Limite de consultas do Zepp atingido. Aguarde antes de tentar novamente."},429);
      if(response.status!==202)return reply({error:"O Zepp não confirmou a solicitação."},502);
      return reply({ok:true,pending:true});
    } catch (e) {
      if(!e.expired)return reply({error:"Falha ao consultar o Zepp."},502);
      await env.DB.prepare("UPDATE zepp_connections SET expired=1 WHERE id=?").bind(connection.id).run();
      return reply({error:"Renove a autorização do Zepp."},409);
    }
  }
  if (body?.action !== "disconnect") return reply({error:"Ação inválida."},400);
  try {
    const access = await zeppAccess(env,connection);
    const response = await zeppFetch("https://api-open.zepp.com/users/-/thirdparty/unauthorize",access,
      {method:"POST",headers:{"content-type":"application/json"}});
    if (!response.ok && ![401,404].includes(response.status)) throw new Error();
  } catch (e) { if(!e.expired)return reply({error:"O Zepp não confirmou a revogação. Você também pode revogar o acesso no app Zepp."},502); }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM zepp_oauth_states WHERE user_id=?").bind(user.user_id),
    env.DB.prepare("DELETE FROM zepp_connections WHERE id=?").bind(connection.id)
  ]);
  return reply({ok:true});
}
