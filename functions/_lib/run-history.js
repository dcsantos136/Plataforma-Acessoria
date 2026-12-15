import {reply} from "./auth.js";

export async function candidates(db,id,from,to){
 const {results}=await db.prepare(`SELECT 'workout:'||w.id target,w.title,w.workout_date day,w.duration_minutes minutes,w.distance_km km,w.trainer_id coach
 FROM workouts w JOIN trainer_athletes t ON t.athlete_id=w.athlete_id AND t.trainer_id=w.trainer_id AND t.status='active'
 WHERE w.athlete_id=? AND w.workout_date BETWEEN ? AND ? AND w.status IN ('released','completed','missed') AND w.cancelled_at IS NULL AND lower(w.modality) LIKE '%corrida%'
 UNION ALL SELECT 'run:'||s.id,s.title,s.workout_date,s.duration_minutes,NULL,s.trainer_id
 FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id AND p.athlete_id=s.athlete_id AND p.trainer_id=s.trainer_id
 JOIN trainer_athletes t ON t.athlete_id=s.athlete_id AND t.trainer_id=s.trainer_id AND t.status='active'
 WHERE s.athlete_id=? AND s.workout_date BETWEEN ? AND ? AND p.published_at IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM running_publications n WHERE n.athlete_id=p.athlete_id AND n.trainer_id=p.trainer_id AND n.week_start=p.week_start AND n.version>p.version AND n.published_at IS NOT NULL)`)
 .bind(id,from,to,id,from,to).all();
 return results;
}

export async function history(db,id,coach){
 const link=await db.prepare(`SELECT last_sync,token_end,share_from,pair_end,token_end>unixepoch() connected,pair_end>unixepoch() pending,
 (SELECT COUNT(*) FROM wearable_runs r WHERE r.athlete=l.athlete AND r.provider=l.provider) total
 FROM wearable_links l WHERE athlete=? AND provider='apple-health'
 AND (? IS NULL OR (share_from IS NOT NULL AND EXISTS(SELECT 1 FROM trainer_athletes t WHERE t.athlete_id=l.athlete AND t.trainer_id=? AND t.status='active')))`).bind(id,coach,coach).first();
 if(!link)return coach?reply({error:"Sem acesso."},403):reply({connected:false,total:0,activities:[]});
 const {results}=await db.prepare(`SELECT id,started,day,metrics,target FROM wearable_runs WHERE athlete=? AND provider='apple-health' ORDER BY started DESC LIMIT 100`).bind(id).all();
 const activities=[],weeks={};
 if(results.length){
   const from=results.at(-1).day,to=results[0].day;
   const plans=(await candidates(db,id,from,to)).filter(p=>!coach||coach===p.coach);
   const other=(await db.prepare(`SELECT started_at,distance_meters,duration_seconds FROM device_activities WHERE user_id=? AND started_at BETWEEN ? AND ?
    UNION ALL SELECT started_at,distance_meters,duration_seconds FROM garmin_activities JOIN garmin_connections USING(account) WHERE user_id=? AND started_at BETWEEN ? AND ?
    UNION ALL SELECT started_at,distance_meters,duration_seconds FROM polar_activities JOIN polar_connections USING(account) WHERE user_id=? AND started_at BETWEEN ? AND ?
    UNION ALL SELECT started_at,distance_meters,duration_seconds FROM zepp_activities z JOIN zepp_connections c ON c.id=z.connection_id WHERE c.user_id=? AND started_at BETWEEN ? AND ?`)
    .bind(...Array(4).fill([id,from,new Date(Date.parse(to)+172800000).toISOString()]).flat()).all()).results;
   const close=(a,b)=>a>0&&b>0&&Math.abs(a-b)<=0.15*b;
   for(const r of results){
     const {externalId,device,sourceApp,...metrics}=JSON.parse(r.metrics);
     const duplicate=other.some(o=>Math.abs(Date.parse(o.started_at)-Date.parse(r.started))<=60000&&
       (close(metrics.distanceMeters,o.distance_meters)||close(metrics.durationSeconds,o.duration_seconds)));
     const options=plans.filter(p=>p.day===r.day&&(!r.target||p.target===r.target)).map(({coach,...p})=>p);
     const match=options[0];
     const comparisons=match?[[metrics.distanceMeters,match.km*1000],[metrics.durationSeconds,match.minutes*60]].filter(([a,b])=>a!=null&&b>0):[];
     const suggested=!duplicate&&!r.target&&options.length===1&&comparisons.length>0&&comparisons.every(([a,b])=>close(a,b));
     activities.push({id:r.id,day:r.day,...metrics,...(coach?{}:{device,sourceApp}),duplicate,options,
       target:coach&&r.target!=="extra"&&!match?null:r.target,suggested});
     if(duplicate)continue;
     const d=new Date(r.day);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
     const w=weeks[d.toISOString().slice(0,10)]??={count:0,meters:null,seconds:null,pairedMeters:0,pairedSeconds:0};
     w.count++;
     if(metrics.distanceMeters!=null)w.meters=(w.meters??0)+metrics.distanceMeters;
     if(metrics.durationSeconds!=null)w.seconds=(w.seconds??0)+metrics.durationSeconds;
     if(metrics.distanceMeters&&metrics.durationSeconds){w.pairedMeters+=metrics.distanceMeters;w.pairedSeconds+=metrics.durationSeconds;}
   }
 }
 for(const w of Object.values(weeks)){
   w.paceSecondsKm=w.pairedMeters?Math.round(w.pairedSeconds*1000/w.pairedMeters):null;
 }
 return reply({connected:!!link.connected,pending:!!link.pending,expired:!!link.token_end&&!link.connected,
   sharing:!!link.share_from,lastSync:link.last_sync,total:link.total,activities,weeks});
}
