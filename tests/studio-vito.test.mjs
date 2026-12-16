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
 const env={DB:{prepare:sql=>({bind:(...args)=>({run:()=>db.prepare(sql).run(...args),first:()=>db.prepare(sql).get(...args),all:()=>({results:db.prepare(sql).all(...args)})})}),batch:queries=>{
 db.exec("BEGIN");try{const result=queries.map(q=>q.all());db.exec("COMMIT");return result}catch(e){db.exec("ROLLBACK");throw e}
 }}}
 const user=id=>({user_id:id,role:id==='a'?'atleta':'treinador(a)'})
 return {db,env,user,load:(id='c')=>loadStudio(env,user(id)),save:(action,item,id='c')=>saveStudio(env,user(id),{action,item})}
}
import {studioVito} from '../functions/_lib/studio-vito.js'
import {studioPlans} from '../functions/_lib/studio-plans.js'
import {panelToday,shiftPanelDate as shift} from '../functions/_lib/panel.js'
const today=panelToday()
async function fixture(t){
 const {db,env,user,load,save}=setup(t)
 Object.assign(env,{VITO_PROVIDER:'gemma',ASSISTANT_PERSONAL_CONTEXT_ENABLED:'true'})
 db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='cf1:2026' WHERE user_id='a'")
 const group=await save('group',{name:'Teste',athleteIds:['a']})
 const model=await save('template',{type:'workout',name:'Privado',minutes:30})
 const state=await load()
 const data={groupId:group.id,from:shift(today,-120),to:shift(today,60)}
 const result=await studioPlans(env,user('c'),state,{groupId:group.id,action:'publish',templateId:model.id,athleteIds:['a'],start:today,key:'test-vito',confirmed:true,acceptConflicts:true})
 const run=(options={},id='c')=>studioVito(env,user(id),state,{...data,...options},result)
 return {run,db,env,s:result.sessions[0]}
}
test('Vito limita período, atualiza métricas e exclui dispositivo mesmo após cache',async t=>{
 const {run,db,s}=await fixture(t)
 assert.equal((await run()).metrics.planned,1)
 await assert.rejects(run({from:'2026-02-30'}),{status:400})
 await assert.rejects(run({from:shift(today,15)}),{status:400})
 const day=shift(today,-1)
 db.prepare('UPDATE studio_sessions SET version=version+1,workout_date=? WHERE id=?').run(day,s.id)
 s.date=day
 assert.equal((await run()).metrics.unrecorded,1)
 s.status='missed'
 assert.equal((await run()).metrics.missed,1)
 s.status='completed'
 s.recordedKm=8
 const r=await run()
 assert.equal(r.metrics.completion,100)
 assert.equal(r.rows[0].km,8)
 assert.ok(!JSON.stringify(r).includes('Privado'))
 db.prepare("INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at,linked_workout_id) VALUES ('w','a','strava','rr','Teste',?,?)").run(day,s.id)
 assert.equal((await run()).metrics.planned,0)
})
test('Vito rejeita outra carteira, revogação e transferência mesmo com estado pré-carregado',async t=>{
 const {db,env,run}=await fixture(t)
 await run()
 for(const p of [run({},'x'),run({},'a'),run({athleteId:'b'}),run({groupId:'outro'})])await assert.rejects(p,{status:403})
 env.VITO_PROVIDER='gemini'
 await assert.rejects(run(),{status:403})
 env.VITO_PROVIDER='gemma'
 db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='legacy'")
 await assert.rejects(run(),{status:403})
 db.exec("UPDATE athlete_profiles SET assistant_context_consent_at='cf1:2026';UPDATE studio_memberships SET left_at='2026-01-01'")
 await assert.rejects(run(),{status:403})
})
