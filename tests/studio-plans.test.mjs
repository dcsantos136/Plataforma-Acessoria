import assert from 'node:assert/strict'
import {test} from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {loadStudio,saveStudio} from '../functions/_lib/studio-data.js'
function setup(t){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 const root=new URL('../',import.meta.url)
 for(const name of ['api/migrations/0001_create_users.sql',...readdirSync(new URL('migrations/',root)).filter(f=>f.endsWith('.sql')).sort().map(f=>'migrations/'+f)])db.exec(readFileSync(new URL(name,root),'utf8'))
 for(const id of ['c','d','x','a','b'])db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES(?,?,?,?,?,'','','')").run(id,'Teste '+id,id+'@example.org',id+'@example.org',['a','b'].includes(id)?'atleta':'treinador(a)')
 db.exec("INSERT INTO assessments(id,name,owner_user_id) VALUES('s','s','c'),('z','z','x');INSERT INTO assessment_trainers(assessment_id,trainer_id) VALUES('s','c'),('s','d'),('z','x');INSERT INTO trainer_athletes(trainer_id,athlete_id) VALUES('c','a'),('x','b')")
 const env={DB:{prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),all:()=>({results:db.prepare(sql).all(...args)})})}),batch:queries=>{
 db.exec("BEGIN");try{const result=queries.map(q=>q.all());db.exec("COMMIT");return result}catch(e){db.exec("ROLLBACK");throw e}
 }}}
 const user=id=>({user_id:id,role:id==='a'?'atleta':'treinador(a)'})
 return {db,env,user,load:(id='c')=>loadStudio(env,user(id)),save:(action,item,id='c')=>saveStudio(env,user(id),{action,item})}
}

import {studioPlans} from '../functions/_lib/studio-plans.js'
test('Studio — 96 prescrições, reservas privadas, revisão, versões e idempotência',async t=>{
 const {db,env,user,load,save}=setup(t)
 for(const id of ['a2','a3','a4']){
  db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES(?,?,?,?,'atleta','','','')").run(id,id,id,id)
  db.prepare("INSERT INTO trainer_athletes(trainer_id,athlete_id) VALUES('c',?)").run(id)
 }
 const athleteIds=['a','a2','a3','a4']
 const g=await save('group',{name:'10 km',athleteIds})
 const workout=await save('template',{name:'Base',type:'workout',km:6,zone:'Z2'})
 const week=await save('template',{name:'Semana',type:'week',items:[2,4,6].map(day=>({day,templateId:workout.id}))})
 const cycle=await save('template',{name:'8 semanas',type:'cycle',items:Array.from({length:8},(_,i)=>({week:i+1,templateId:week.id}))})
 const state=await load(),run=d=>studioPlans(env,user('c'),state,d)
 const body={groupId:g.id,athleteIds,start:'2030-01-07',mode:'15',templateId:cycle.id,key:'12345678',acceptConflicts:true,confirmed:true}
 await assert.rejects(run({...body,action:'publish'}),{status:409})
 for(const [i,a] of state.athletes.entries())a.zones=[{name:'Z2',paceFastSecondsPerKm:300+i*30,paceSlowSecondsPerKm:360+i*30}]
 const sample=await run({...body,action:'preview'})
 assert.equal(sample.sessions.length,96)
 assert.equal(sample.sessions.filter(r=>r.live).length,24)
 assert.equal(new Set(sample.sessions.map(r=>r.minutes)).size,4)
 await assert.rejects(run({...body,action:'publish',review:'outdated'}),{status:409})
 await assert.rejects(run({...body,action:'preview',templateVersion:9}),{status:409})
 assert.equal((await run({...body,mode:'month',start:'2030-01-31',action:'preview'})).plans[0].until,'2030-02-28')
 for(const mode of ['7','month','all','manual']){
   const p=await run({...body,mode,until:'2030-01-13',action:'preview'})
   assert.equal(p.sessions.filter(x=>x.live).length,mode==='all'?96:mode==='month'?52:12)
 }
 const {sessions,plans}=await run({...body,action:'publish',review:sample.review})
 const count=()=>db.prepare("SELECT COUNT(*) AS n FROM workouts").get().n
 assert.equal(count(),24)
 await run({...body,action:'publish'})
 assert.equal(count(),24)
 const edit={action:'edit',id:sessions[0].id,version:1,km:5,confirmed:true,acceptConflicts:true}
 assert.equal((await run({...edit,confirmed:false,date:"2030-01-10"})).sessions[0].date,"2030-01-10")
 await run(edit)
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM workouts WHERE distance_km=5").get().n,1)
 assert.equal(state.templates[0].km,6)
 await assert.rejects(run(edit),{status:409})
 db.prepare("UPDATE workouts SET status='completed' WHERE id=?").run(edit.id)
 await assert.rejects(run({...edit,version:2}),{status:409})
 await run({action:'release',planId:plans[0].id,until:plans[0].end,confirmed:true,acceptConflicts:true})
 assert.equal(count(),96)
 for(const a of state.athletes)a.zones[0].paceFastSecondsPerKm-=20
 const update={action:'zones',groupId:g.id,athleteIds}
 const changed=await run(update)
 assert.equal(changed.sessions.length,95)
 await run({...update,confirmed:true,acceptConflicts:true})
 assert.equal((await run(update)).sessions.length,0)
 assert.equal((await studioPlans(env,user('x'),await load('x'))).sessions.length,0)
 assert.equal((await run({...body,action:'preview',weekOffset:2})).sessions.length,72)
})

test('Studio - janela automática libera uma única vez e rejeita execução externa',async t=>{
 const {db,env,user,load,save}=setup(t)
 const {panelToday,shiftPanelDate}=await import('../functions/_lib/panel.js')
 const {releaseDue}=await import('../functions/_lib/studio-plans.js')
 const {onRequestPost}=await import('../functions/api/studio-schedule.js')
 assert.equal((await onRequestPost({env,request:new Request("https://vetrafit.com.br/api/studio-schedule",{method:"POST"})})).status,403)
 const model=await save('template',{name:'Base',type:'workout',minutes:30})
 const week=await save('template',{name:'Semana',type:'week',items:[{day:1,templateId:model.id}]})
 const cycle=await save('template',{name:'2 semanas',type:'cycle',items:[1,2].map(weekNo=>({week:weekNo,templateId:week.id}))})
 const today=panelToday()
 await studioPlans(env,user('c'),await load(),{action:'publish',templateId:cycle.id,athleteIds:['a'],start:today,mode:'7',automatic:true,confirmed:true,acceptConflicts:true,key:'schedule-test'})
 db.prepare("UPDATE studio_plans SET data_json=json_set(data_json,'$.until',?)").run(shiftPanelDate(today,-1))
 assert.equal((await releaseDue(env)).released,0)
 db.prepare("UPDATE studio_plans SET data_json=json_set(data_json,'$.until',?,'$.mode','15')").run(shiftPanelDate(today,-1))
 assert.equal((await releaseDue(env)).released,1)
 assert.equal((await releaseDue(env)).released,0)
})
