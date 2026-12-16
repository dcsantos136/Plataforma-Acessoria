import {notifyWorkoutPublished} from "./notifications.js"
import {sendGarminTraining} from "./garmin-training.js"
import {pushStudioZepp,zeppConfigured} from "./zepp.js"
import {panelToday} from "./panel.js"

const join=` FROM studio_delivery j JOIN studio_sessions s ON s.id=j.session_id AND s.live=1 AND s.version=j.revision
 JOIN studio_plans p ON p.id=s.plan_id
 JOIN assessment_trainers m ON m.trainer_id=p.trainer_id AND m.assessment_id=p.assessment_id AND m.status='active'
 JOIN trainer_athletes l ON l.trainer_id=p.trainer_id AND l.athlete_id=s.athlete_id AND l.status='active'
 JOIN workouts w ON w.id=s.id AND w.trainer_id=p.trainer_id AND w.athlete_id=s.athlete_id AND w.cancelled_at IS NULL
 AND w.replacement_id IS NULL AND w.workout_date=s.workout_date
 AND (s.sync=1 OR j.provider='notice')
 AND (p.group_id IS NULL OR EXISTS (SELECT 1 FROM studio_memberships sm JOIN studio_groups g ON g.id=sm.group_id
   WHERE sm.group_id=p.group_id AND sm.left_at IS NULL AND sm.athlete_id=s.athlete_id
   AND g.trainer_id=p.trainer_id AND g.assessment_id=p.assessment_id AND coalesce(json_extract(g.data_json,'$.archived'),0)=0)) `
export async function deliveryList(env,trainer){
 return (await env.DB.prepare('SELECT j.session_id id,j.provider,j.state,j.attempts'+join+" WHERE p.trainer_id=? AND j.provider!='notice'").bind(trainer).all()).results
}
async function deliver(env,j){
 if(j.workout_date<panelToday() || j.status!=='released')return 'closed'
 if(j.provider==='notice'){
   await notifyWorkoutPublished(env,j.session_id,j.trainer_id)
   return 'done'
 }
 const x=JSON.parse(j.data_json)
 if(j.provider==='garmin'){
   if(!await env.DB.prepare("SELECT 1 FROM garmin_connections WHERE user_id=? AND expired=0").bind(j.athlete_id).first())return 'auth'
   if(await env.DB.prepare("SELECT 1 FROM garmin_training_exports WHERE workout_id=? AND sent_at IS NOT NULL").bind(j.session_id).first())return 'review'
   return (await sendGarminTraining(env,j.session_id,j.trainer_id))?.sent?'done':'failed'
 }
 if(j.provider!=='zepp')return 'unsupported'
 const connection=await env.DB.prepare('SELECT * FROM zepp_connections WHERE user_id=?').bind(j.athlete_id).first()
 if(!connection||!zeppConfigured(env))return 'auth'
 if(!x.fast||!x.slow||!x.minutes||x.repeat>1||x.modality!=='Corrida')return 'unsupported'
 const other=await env.DB.prepare(`SELECT 1 FROM workouts WHERE athlete_id=? AND workout_date=? AND id<>? AND cancelled_at IS NULL AND status='released'
 UNION ALL SELECT 1 FROM running_publication_sessions WHERE athlete_id=? AND workout_date=? LIMIT 1`).bind(j.athlete_id,j.workout_date,j.session_id,j.athlete_id,j.workout_date).first()
 if(other)return 'review'
 return (await pushStudioZepp(env,connection,{...x,date:j.workout_date,id:j.session_id}))?.count===1?'done':'failed'
}
export async function flushStudio(env,trainer=null,retry=null){
 const rows=await env.DB.prepare('SELECT j.*,s.athlete_id,s.workout_date,s.data_json,p.trainer_id,w.status'+join+
   ` WHERE (? IS NULL OR p.trainer_id=?) AND ((? IS NULL AND j.state='pending') OR
    (j.session_id=? AND (j.state IN ('failed','auth') OR (j.state='sending' AND j.updated_at<unixepoch()-300))))
    ORDER BY j.updated_at,j.rowid LIMIT 6`).bind(trainer,trainer,retry,retry).all()
 await Promise.all(rows.results.map(async j=>{
   const keys=[j.session_id,j.revision,j.provider]
   const claim=await env.DB.prepare(`UPDATE studio_delivery SET state='sending',attempts=attempts+1,updated_at=unixepoch()
    WHERE session_id=? AND revision=? AND provider=? AND state=? AND attempts=?
    AND EXISTS (SELECT 1 ${join} WHERE j.session_id=? AND j.revision=? AND j.provider=? AND p.trainer_id=? AND w.status=?)
    RETURNING revision`).bind(...keys,j.state,j.attempts,...keys,j.trainer_id,j.status).first()
   if(!claim)return
   let state
   try{state=await deliver(env,j)}catch(e){state=e.expired||e.status===409||/não autorizou|renove a autorização/i.test(e.message)?'auth':'failed'}
   await env.DB.prepare("UPDATE studio_delivery SET state=?,updated_at=unixepoch() WHERE session_id=? AND revision=? AND provider=? AND attempts=?").bind(state,...keys,j.attempts+1).run()
 }))
}
