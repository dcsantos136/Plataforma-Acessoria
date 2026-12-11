import {requireUser,reply,sameOrigin,parseJson,randomToken,sha256,setOAuthStateCookie} from "../../../_lib/auth.js";
import {configured,redirectUri,now,garmin,accessToken} from "../../../_lib/garmin.js";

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
  const workoutId=url.searchParams.get("workoutId");
  if(workoutId!==null){
    const rows=await env.DB.prepare(`SELECT a.id,a.title,a.started_at,a.distance_meters,a.duration_seconds
      FROM garmin_connections c JOIN garmin_activities a ON a.account=c.account
      JOIN workouts w ON w.athlete_id=c.user_id AND w.id=?
      WHERE c.user_id=? AND c.expired=0 AND w.status='released' AND w.cancelled_at IS NULL
        AND date(a.started_at,'-03:00')=w.workout_date
        AND NOT EXISTS (SELECT 1 FROM garmin_workout_links l WHERE l.account=a.account AND l.activity_id=a.id)
      ORDER BY a.started_at DESC,a.id DESC`).bind(workoutId,user.user_id).all();
    return reply({activities:rows.results||[]});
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
  }catch(e){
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
