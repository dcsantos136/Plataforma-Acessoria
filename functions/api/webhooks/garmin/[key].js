import {configured} from "../../../_lib/garmin.js";
import {completeGarminTraining} from "../../../_lib/garmin-training.js";
import {readLimited} from "../../../_lib/zepp.js";

export async function onRequestPost({env,request,params}){
  if(!configured(env)||params.key!==env.GARMIN_WEBHOOK_KEY)return new Response(null,{status:404});
  const operations=[];
  let recorded;
  try{
    const payload=JSON.parse(await (await readLimited(request,512*1024)).text());
    const regular=payload.activities||[],manual=payload.manuallyUpdatedActivities||[];
    if(!Array.isArray(regular)||!Array.isArray(manual)||(!("activities" in payload)&&!("manuallyUpdatedActivities" in payload))||regular.length+manual.length>50)throw new Error();
    recorded=regular;
    const activities=[...regular,...manual];
    const metric=v=>{if(v==null)return null;if(!Number.isFinite(v)||v<0)throw new Error();return v;};
    for(const a of activities){
      if(!a.userId||typeof a.userId!=="string"||!a.summaryId||typeof a.summaryId!=="string")throw new Error();
      const date=a.startTimeInSeconds==null?null:new Date(metric(a.startTimeInSeconds)*1000).toISOString();
      operations.push(env.DB.prepare(`INSERT INTO garmin_activities(account,id,title,started_at,distance_meters,duration_seconds)
        SELECT account,?,?,?,?,? FROM garmin_connections WHERE account=? AND expired=0
        ON CONFLICT(account,id) DO UPDATE SET title=excluded.title,started_at=excluded.started_at,
        distance_meters=excluded.distance_meters,duration_seconds=excluded.duration_seconds`)
        .bind(a.summaryId,String(a.activityName||a.activityType||"").slice(0,160),date,metric(a.distanceInMeters),metric(a.durationInSeconds),a.userId));
      operations.push(env.DB.prepare("UPDATE garmin_connections SET last_sync_at=? WHERE account=? AND expired=0")
        .bind(new Date().toISOString(),a.userId));
    }
  }catch{return new Response(null,{status:400});}
  if(operations.length)await env.DB.batch(operations);
  for(const activity of recorded) await completeGarminTraining(env,activity);
  return new Response(null,{status:200});
}
