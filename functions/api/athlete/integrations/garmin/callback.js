import {requireUser,clearOAuthStateCookie,oauthStateMatches,sha256} from "../../../../_lib/auth.js";
import {configured,garmin,tokens,redirectUri,now} from "../../../../_lib/garmin.js";

export async function onRequestGet({request,env}){
  const {user,error}=await requireUser(request,env,"atleta");
  if(error)return error;
  const finish=result=>new Response(null,{status:303,headers:{location:"/app.html?garmin="+result+"#integrations",
    "set-cookie":clearOAuthStateCookie(request),"cache-control":"no-store"}});
  const url=new URL(request.url), state=url.searchParams.get("state"), code=url.searchParams.get("code");
  if(!configured(env)||url.origin!==env.APP_BASE_URL||!oauthStateMatches(request,state))return finish("invalid");
  const row=await env.DB.prepare("DELETE FROM garmin_states WHERE user_id=? AND state_hash=? AND expires>? RETURNING verifier")
    .bind(user.user_id,await sha256(state),now()).first();
  if(!row)return finish("invalid");
  if(!code||code.length>2048)return finish("cancelled");
  try{
    const t=await tokens(env,{grant_type:"authorization_code",code,code_verifier:row.verifier,redirect_uri:redirectUri(env)});
    await garmin(t.access,"permissions");
    const {userId}=await garmin(t.access,"id");
    if(typeof userId!=="string"||!userId)return finish("failed");
    const saved=await env.DB.prepare(`INSERT INTO garmin_connections(user_id,account,access_enc,refresh_enc,expires)
      VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET access_enc=excluded.access_enc,
      refresh_enc=excluded.refresh_enc,expires=excluded.expires,expired=0 WHERE account=excluded.account`)
      .bind(user.user_id,userId,t.enc,t.refresh,t.expires).run();
    return finish(saved.meta.changes?"connected":"failed");
  }catch{return finish("failed");}
}
