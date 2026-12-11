import {requireUser,reply,sameOrigin,parseJson,randomToken,sha256,setOAuthStateCookie} from "../../../_lib/auth.js";
import {configured,redirectUri,now,garmin,requestRecentActivities,accessToken} from "../../../_lib/garmin.js";

export async function onRequestGet({request,env}){
  const {user,error}=await requireUser(request,env,"atleta");
  if(error)return error;
  const url=new URL(request.url);
  if(!configured(env))return reply({configured:false,connected:false,activities:[]});
  if(url.searchParams.get("connect")==="1"){
    if(url.origin!==env.APP_BASE_URL)return reply({error:"Origem inválida."},403);
    const state=randomToken(32), verifier=randomToken(48);
    await env.DB.prepare("INSERT OR REPLACE INTO garmin_states(user_id,state_hash,verifier,expires) VALUES(?,?,?,?)")
      .bind(user.user_id,await sha256(state),verifier,now()+600).run();
    const query=new URLSearchParams({client_id:env.GARMIN_CLIENT_ID,response_type:"code",redirect_uri:redirectUri(env),
      state,code_challenge_method:"S256",code_challenge:await sha256(verifier)});
    return new Response(null,{status:303,headers:{location:"https://connect.garmin.com/oauth2Confirm?"+query,
      "set-cookie":setOAuthStateCookie(request,state),"cache-control":"no-store"}});
  }
  const c=await env.DB.prepare("SELECT account,expired,last_sync_at FROM garmin_connections WHERE user_id=?").bind(user.user_id).first();
  const rows=c&&!c.expired?await env.DB.prepare("SELECT 'garmin' AS provider,title,started_at,distance_meters,duration_seconds FROM garmin_activities WHERE account=? ORDER BY started_at DESC,id DESC LIMIT 5").bind(c.account).all():null;
  return reply({configured:true,connected:!!c,expired:!!c?.expired,lastSyncAt:c?.last_sync_at,activities:rows?.results||[]});
}

export async function onRequestPost({request,env}){
  if(!await sameOrigin(request,env))return reply({error:"Origem inválida."},403);
  const {user,error}=await requireUser(request,env,"atleta");
  if(error)return error;
  const action=(await parseJson(request))?.action;
  if(!["sync","disconnect"].includes(action)||!configured(env))return reply({error:"Ação indisponível."},400);
  const c=await env.DB.prepare("SELECT * FROM garmin_connections WHERE user_id=?").bind(user.user_id).first();
  if(!c)return reply({error:"Conecte a Garmin."},409);
  try{
    const access=await accessToken(env,c);
    await garmin(access,action==="sync"?"permissions":"registration");
    if(action==="sync")await requestRecentActivities(access);
  }catch(e){
    if(e.backfillStatus){
      const reason=e.endpointDisabled?"A Garmin confirmou que o endpoint de atividades não está habilitado para a Vetra. A configuração de Activity Summary precisa ser ativada no portal do desenvolvedor.":e.backfillStatus===412&&e.permissionMissing?"A Garmin recusou o histórico por autorização. Como Atividades já está habilitado, desconecte e conecte novamente a Garmin para renovar o consentimento. Se persistir, a Garmin precisa confirmar a permissão de Activity Summary para esta conta e aplicativo.":e.backfillStatus===412?"A Garmin não aceitou a solicitação de histórico (412). O escopo Atividades foi confirmado; verifique no portal Garmin se Activity Summary está habilitado para o aplicativo e, depois, reconecte a conta.":e.backfillStatus===403?"A Garmin recusou o acesso ao histórico.":e.backfillStatus===429?"A Garmin limitou as consultas. Aguarde antes de repetir.":"A Garmin recusou a consulta ao histórico.";
      return reply({error:reason+" (GARMIN-HIST-"+e.backfillStatus+")"},424);
    }
    if(!e.expired)return reply({error:"Falha ao consultar a Garmin. Tente novamente."},424);
    if(action==="sync"){
      await env.DB.prepare("UPDATE garmin_connections SET expired=1 WHERE user_id=? AND account=?").bind(user.user_id,c.account).run();
      return reply({error:"Renove a autorização de atividades da Garmin."},409);
    }
  }
  if(action==="disconnect"){
    await env.DB.batch([env.DB.prepare("DELETE FROM garmin_connections WHERE user_id=? AND account=?").bind(user.user_id,c.account),
      env.DB.prepare("DELETE FROM garmin_states WHERE user_id=?").bind(user.user_id)]);
  }
  return reply({ok:true,pending:action==="sync"});
}
