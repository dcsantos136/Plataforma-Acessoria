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
 return {db,load:(id='c')=>loadStudio(env,user(id)),save:(action,item,id='c')=>saveStudio(env,user(id),{action,item})}
}
test('Studio — vínculos, isolamento, transferência, revisão e desvinculação',async t=>{
 const {db,load,save}=setup(t)
 await assert.rejects(load('a'),{status:403})
 const group={name:'10 km',athleteIds:['a'],primaryIds:['a'],assistants:['d']}
 const first=await save('group',group)
 await assert.rejects(save('group',{name:'a',athleteIds:['b']}),{status:403})
 assert.equal((await load('x')).groups.length,0)
 assert.equal((await load('d')).groups[0].athleteIds.length,0)
 const second=await save('group',{...group,transferFrom:{a:first.id}})
 const state=await load()
 assert.equal(state.groups[0].version,2)
 assert.deepEqual(state.groups[1].primaryIds,['a'])
 assert.equal(state.memberships.filter(m=>m.leftAt).length,1)
 await assert.rejects(save('group',{...first,...group}),{status:409})
 await save('group',{...second,...group,archived:true})
 db.exec("UPDATE trainer_athletes SET status='inactive' WHERE athlete_id='a'")
 assert.equal((await load()).athletes.length,0)
 assert.equal(db.prepare("SELECT count(*) n FROM studio_memberships WHERE left_at IS NULL").get().n,0)
})
test('Studio — snapshots imutáveis e rascunho privado',async t=>{
 const {load,save}=setup(t)
 const workout={name:'Contínuo',type:'workout',km:6}
 const ref=await save('template',workout)
 await save('template',{...workout,...ref,km:9})
 const week=await save('template',{name:'Semana',type:'week',items:[{templateId:ref.id,day:2,version:1,template:{km:999}}]})
 await save('template',{name:'Ciclo',type:'cycle',items:[{templateId:week.id,week:1}]})
 const state=await load()
 assert.equal(state.templates[2].items[0].template.items[0].template.km,6)
 await assert.rejects(save('template',{name:'Semana',type:'week',items:[{templateId:ref.id}]},'x'))
 await save('draft',{athleteIds:['a'],step:4})
 assert.equal((await load()).drafts[0].step,4)
 assert.equal((await load('x')).drafts.length,0)
})
