import {clearOAuthStateCookie,createSession,cookieToken,oauthCookieName,sha256} from "../../../../_lib/auth.js";
import {configured,garmin,tokens,redirectUri,now} from "../../../../_lib/garmin.js";

export async function onRequestGet({request,env}){
  const finish=(result,sessionCookie="")=>{
    const response=new Response(null,{status:303,headers:{location:"/app.html?garmin="+result+"#integrations",
      "set-cookie":clearOAuthStateCookie(request),"cache-control":"no-store"}});
    if(sessionCookie)response.headers.append("set-cookie",sessionCookie);
    return response;
  };
  const url=new URL(request.url), returnedState=url.searchParams.get("state"), code=url.searchParams.get("code");
  if(!configured(env))return finish("invalid-config");
  if(url.origin!==env.APP_BASE_URL)return finish("invalid-origin");
  const state=returnedState||cookieToken(request,oauthCookieName(request));
  if(!state||state.length>256)return finish("invalid-state-missing");
  // The short-lived, one-time state links this callback to the authenticated
  // athlete who started OAuth, even when Garmin Connect returns in another browser context.
  const row=await env.DB.prepare("DELETE FROM garmin_states WHERE state_hash=? AND expires>? RETURNING user_id,verifier")
    .bind(await sha256(state),now()).first();
  if(!row)return finish("invalid-state-expired");
  const user=await env.DB.prepare("SELECT id FROM users WHERE id=? AND role='atleta'").bind(row.user_id).first();
  if(!user)return finish("invalid-athlete");
  if(!code||code.length>2048)return finish("cancelled");
  let stage="token";
  try{
    const t=await tokens(env,{grant_type:"authorization_code",code,code_verifier:row.verifier,redirect_uri:redirectUri(env)});
    stage="permission";
    await garmin(t.access,"permissions");
    stage="identity";
    const {userId}=await garmin(t.access,"id");
    if(typeof userId!=="string"||!userId)return finish("failed-identity");
    stage="save";
    const saved=await env.DB.prepare(`INSERT INTO garmin_connections(user_id,account,access_enc,refresh_enc,expires)
      VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET access_enc=excluded.access_enc,
      refresh_enc=excluded.refresh_enc,expires=excluded.expires,expired=0 WHERE account=excluded.account`)
      .bind(user.id,userId,t.enc,t.refresh,t.expires).run();
    if(!saved.meta.changes)return finish("failed-save");
    stage="session";
    const sessionCookie=await createSession(env,user.id,request);
    return finish("connected",sessionCookie);
  }catch(error){
    if(stage==="permission"&&error.permissionMissing)return finish("failed-permission-missing");
    if(stage==="permission")return finish("failed-permission-"+(error.permissionCode||"network"));
    const tokenCode=stage==="token"&&error.oauthError?"-"+error.oauthError:"";
    return finish("failed-"+stage+tokenCode);
  }
}
