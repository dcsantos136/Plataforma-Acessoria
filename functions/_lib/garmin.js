import {openToken,sealToken} from "./wearables.js";

export const configured = env => Boolean(env.GARMIN_CLIENT_ID && env.GARMIN_CLIENT_SECRET &&
  env.APP_BASE_URL && env.WEARABLES_ENCRYPTION_KEY && /^[\w-]{32,128}$/.test(env.GARMIN_WEBHOOK_KEY||""));
export const redirectUri = env => env.APP_BASE_URL+"/api/athlete/integrations/garmin/callback";
export const now = ()=>Math.floor(Date.now()/1000);
const expired = ()=>Object.assign(new Error("Autorização expirada."),{expired:true});

export async function tokens(env,fields){
  const res=await fetch("https://connectapi.garmin.com/di-oauth2-service/oauth/token",{
    method:"POST",redirect:"manual",signal:AbortSignal.timeout(12000),
    body:new URLSearchParams({client_id:env.GARMIN_CLIENT_ID,client_secret:env.GARMIN_CLIENT_SECRET,...fields})
  }).catch(()=>{throw Object.assign(new Error("Garmin indisponível"),{oauthError:"network"});});
  if(!res.ok){
    const response=await res.json().catch(()=>({}));
    const code=typeof response.error==="string"?response.error.toLowerCase():"";
    const safeCode=["invalid_client","invalid_grant","invalid_request","unauthorized_client"].includes(code)?code:"http_"+res.status;
    if(res.status===401||code==="invalid_grant")throw Object.assign(expired(),{oauthError:safeCode,status:res.status});
    throw Object.assign(new Error("Garmin indisponível"),{oauthError:safeCode,status:res.status});
  }
  const t=await res.json().catch(()=>null);
  if(!t?.access_token||!t.refresh_token||!(Number(t.expires_in)>0))throw Object.assign(new Error("Resposta inválida"),{oauthError:"response"});
  try{
    const enc=await sealToken(env,t.access_token);
    const refresh=await sealToken(env,t.refresh_token);
    return {access:t.access_token,enc,refresh,expires:now()+Number(t.expires_in)};
  }catch{
    throw Object.assign(new Error("Falha ao proteger a conexão"),{oauthError:"storage"});
  }
}
export async function garmin(access,path){
  const res=await fetch("https://apis.garmin.com/wellness-api/rest/user/"+path,{
    method:path==="registration"?"DELETE":"GET",headers:{Authorization:"Bearer "+access},
    redirect:"manual",signal:AbortSignal.timeout(12000)
  });
  if(path==="registration"&&(res.ok||res.status===404))return;
  if(path==="permissions"&&!res.ok){
    throw Object.assign(new Error("Garmin permission request failed"),{permissionCode:"http-"+res.status,expired:res.status===401});
  }
  if([401,403].includes(res.status))throw expired();
  if(!res.ok)throw new Error("Falha na consulta Garmin");
  const value=await res.json().catch(()=>null);
  if(path==="permissions"){
    // Garmin's OAuth guide also shows a single nested array of permissions.
    const list=Array.isArray(value)?value:value?.permissions;
    const grants=Array.isArray(list)&&list.length===1&&Array.isArray(list[0])?list[0]:list;
    if(!Array.isArray(grants)||!grants.every(item=>typeof item==="string"))throw Object.assign(new Error("Formato de permissoes inesperado"),{permissionCode:"format"});
    if(!grants.includes("ACTIVITY_EXPORT"))throw Object.assign(expired(),{permissionMissing:true});
  }
  return value;
}
// Garmin returns activity summaries asynchronously through the configured PUSH endpoint.
export async function requestRecentActivities(access){
  const end=now();
  const query=new URLSearchParams({
    summaryStartTimeInSeconds:String(end-7*86400),
    summaryEndTimeInSeconds:String(end)
  });
  const response=await fetch("https://apis.garmin.com/wellness-api/rest/backfill/activities?"+query,{
    headers:{Authorization:"Bearer "+access},redirect:"manual",signal:AbortSignal.timeout(12000)
  });
  if(response.status===409)return;
  if(response.status===401)throw expired();
  if(!response.ok){
    const body=await response.clone().json().catch(async()=>({errorMessage:await response.text().catch(()=>"")}));
    const detail=String(body?.errorMessage||body?.message||"");
    const endpointDisabled=/endpoint.{0,30}(not enabled|disabled)|not enabled.{0,30}endpoint/i.test(detail);
    const permissionMissing=/permission|consent|authorization|not authorized/i.test(detail);
    throw Object.assign(new Error("Falha ao solicitar atividades recentes."),{
      backfillStatus:response.status,endpointDisabled,permissionMissing
    });
  }
}
export async function accessToken(env,c){
  if(c.expires>now()+60)return openToken(env,c.access_enc);
  const t=await tokens(env,{grant_type:"refresh_token",refresh_token:await openToken(env,c.refresh_enc)});
  const updated=await env.DB.prepare("UPDATE garmin_connections SET access_enc=?,refresh_enc=?,expires=? WHERE account=? AND refresh_enc=?")
    .bind(t.enc,t.refresh,t.expires,c.account,c.refresh_enc).run();
  if(!updated.meta.changes)throw new Error("Conexão alterada");
  return t.access;
}
