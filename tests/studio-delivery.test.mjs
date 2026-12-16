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

import {studioPlans} from '../functions/_lib/studio-plans.js'
import {deliveryList,flushStudio} from '../functions/_lib/studio-delivery.js'

async function queue(t,zoned=false){
 const {db,env,user,load,save}=setup(t)
 db.exec("INSERT INTO zepp_connections(id,user_id,zepp_user_id,access_enc,refresh_enc,expires_at,connected_at) VALUES('z','a','A','-','-',0,0); INSERT INTO garmin_connections(user_id,account,access_enc,refresh_enc,expires,expired) VALUES('a','A','-','-',0,1)")
 const group=await save('group',{name:'Grupo',athleteIds:['a']})
 const template=await save('template',{name:'Leve',type:'workout',minutes:30,zone:zoned?'Z2':''})
 const state=await load()
 if(zoned)state.athletes[0].zones=[{name:'Z2',paceFastSecondsPerKm:300,paceSlowSecondsPerKm:360}]
 const {sessions}=await studioPlans(env,user('c'),state,{action:'publish',templateId:template.id,groupId:group.id,athleteIds:['a'],start:'2030-01-07',sync:true,key:'delivery-test',confirmed:true,acceptConflicts:true})
 return {db,env,id:sessions[0].id}
}

test('Fila do Studio preserva publicação, restringe por treinador e repete somente o envio elegível',async t=>{
 const {env,db,id}=await queue(t)
 assert.deepEqual(await deliveryList(env,'x'),[])
 await flushStudio(env,'x')
 assert.equal(db.prepare('SELECT SUM(attempts) n FROM studio_delivery').get().n,0)
 await Promise.all([flushStudio(env,'c'),flushStudio(env,'c')])
 const rows=await deliveryList(env,'c')
 assert.equal(rows.length,2)
 assert.ok(rows.every(x=>x.state==='auth'&&x.attempts===1))
 assert.equal(db.prepare("SELECT count(*) n FROM workouts WHERE status='released'").get().n,1)
 assert.equal(db.prepare("SELECT count(*) n FROM notifications WHERE type='workout_published'").get().n,1)
 await flushStudio(env,'c',id)
 assert.ok((await deliveryList(env,'c')).every(x=>x.attempts===2))
 assert.equal(db.prepare("SELECT attempts FROM studio_delivery WHERE provider='notice'").get().attempts,1)
})

test('Fila revalida vínculo antes de obter a tarefa e protege a transferência',async t=>{
 const {env,db}=await queue(t)
 const prepare=env.DB.prepare
 env.DB.prepare=sql=>{
   if(sql.startsWith('UPDATE studio_delivery SET state=')&&sql.includes('RETURNING revision')){
     db.exec("UPDATE trainer_athletes SET status='inactive' WHERE trainer_id='c'")
   }
   return prepare(sql)
 }
 await flushStudio(env,'c')
 assert.equal(db.prepare('SELECT SUM(attempts) n FROM studio_delivery').get().n,0)
 db.exec("UPDATE trainer_athletes SET status='active' WHERE trainer_id='c';UPDATE studio_memberships SET left_at='2030-01-01'")
 assert.deepEqual(await deliveryList(env,'c'),[])
})

import {sealToken} from '../functions/_lib/wearables.js'
test('Zepp exige confirmação na resposta e não altera a publicação em falha parcial',async t=>{
 const {db,env,id}=await queue(t,true)
 Object.assign(env,{ZEPP_CLIENT_ID:'test',ZEPP_CLIENT_SECRET:'test',WEARABLES_ENCRYPTION_KEY:btoa('a'.repeat(32))})
 db.prepare("UPDATE zepp_connections SET access_enc=?,expires_at=unixepoch()+7200").run(await sealToken(env,'test'))
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   calls.push(JSON.parse(options.body))
   return Response.json({code:calls.length===1?0:1})
 })
 await flushStudio(env,'c')
 const status=async()=>Object.fromEntries((await deliveryList(env,'c')).map(x=>[x.provider,x.state]))
 assert.deepEqual(await status(),{zepp:'failed',garmin:'auth'})
 await flushStudio(env,'c',id)
 assert.deepEqual(await status(),{zepp:'done',garmin:'auth'})
 assert.deepEqual(calls[0],calls[1])
 assert.equal(calls[0].workouts.length,1)
 assert.equal(calls[0].startDate,calls[0].endDate)
 assert.equal(calls[0].workouts[0].steps[0].targetValueLow,300)
 assert.equal(db.prepare("SELECT status FROM workouts WHERE id=?").get(id).status,'released')
})
