import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {onRequestPost} from '../functions/api/public/audience.js'
import {onRequestGet} from '../functions/api/admin/overview.js'
import {sha256} from '../functions/_lib/auth.js'
const host='https://vetrafit.com.br'
function setup(t){
  function database(file){
    const db=new DatabaseSync(':memory:')
    t.after(()=>db.close())
    db.exec(readFileSync(new URL('../'+file,import.meta.url),'utf8'))
    function statement(sql,args=[]){
      const q=db.prepare(sql)
      return {bind:(...a)=>statement(sql,a),first:()=>q.get(...args),all:()=>({results:q.all(...args)}),run:()=>q.run(...args)}
    }
    return {db,prepare:statement,batch:async stmts=>stmts.map(s=>s.run())}
  }
  const env={DB:database('migrations/0035_platform_admin.sql'),VITO_DB:database('docs/vito/schema.sql'),VITO_FREE:'production'}
  const id=crypto.randomUUID()
  const post=(data,origin=host)=>{
    const body=JSON.stringify({version:1,channel:'google',id,...data})
    return onRequestPost({env,request:new Request(host+'/api/public/audience',{method:'POST',body,headers:{origin,'content-length':String(body.length),'content-type':'application/json'}})})
  }
  const admin=(token='',query='')=>onRequestGet({env,request:new Request(host+'/api/admin/overview'+query,{headers:{cookie:'__Host-vetra_session='+token}})})
  return {env,post,admin,id,db:env.VITO_DB.db}
}
test('recusa, eventos permitidos, deduplicação, campanhas independentes e revogação',async t=>{
  const {post,db,id}=setup(t)
  assert.equal((await post({event:'landing'})).status,400)
  assert.equal((await post({event:'landing',analytics:true},'https://example.com')).status,403)
  assert.equal((await post({event:'private',analytics:true})).status,400)
  assert.equal((await post({event:'campaign',medium:'cpc',analytics:true})).status,400)
  assert.equal((await post({event:'campaign',marketing:true,medium:'cpc',id:undefined})).status,200)
  assert.equal(db.prepare('SELECT count(*) n FROM audience').get().n,0)
  for(let i=0;i<2;i++)assert.equal((await post({event:'landing',analytics:true})).status,200)
  const rows=db.prepare('SELECT * FROM audience').all()
  assert.equal(rows.length,1)
  assert.notEqual(rows[0].visitor,id)
  assert.equal((await post({event:'erase'})).status,200)
  assert.equal(db.prepare('SELECT count(*) n FROM audience').get().n,0)
})
test('painel exige sessão, titular verificado e autorização exclusiva. Resposta agregada',async t=>{
  const {env,post,admin}=setup(t)
  const db=env.DB.db
  db.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,name,email,role,gender,email_normalized,email_verified_at,created_at);
    CREATE TABLE sessions(user_id,token_hash,expires_at);
    CREATE TABLE assessments(id);
    INSERT INTO users VALUES('1','Titular','privado','treinador(a)',NULL,'administracao@vetrafit.com.br',NULL,date('now')),('2','Outro','outro','atleta',NULL,'outro',1,date('now'));
    INSERT INTO platform_admin VALUES(1,'1')`)
  for(const id of ['1','2'])db.prepare("INSERT INTO sessions VALUES(?,?,'2099')").run(id,await sha256(id))
  assert.equal((await admin()).status,401)
  assert.equal((await admin('1')).status,403)
  db.exec("UPDATE users SET email_verified_at=1")
  assert.equal((await admin('2')).status,403)
  assert.equal((await admin('1','?days=900')).status,400)
  assert.deepEqual(await (await admin('1','?check=1')).json(),{allowed:true})
  for(const event of ['landing','vito_chat','signup_start','signup_done'])await post({event,analytics:true})
  const result=await (await admin('1')).json()
  assert.equal(result.accounts.registrations,2)
  assert.equal(result.summary.converted,1)
  assert.equal(result.summary.assisted,1)
  assert.equal(result.channels[0].name,'google')
  assert.doesNotMatch(JSON.stringify(result),/privado|Titular|@/)
  env.VITO_FREE='preview'
  assert.equal((await admin('1')).status,403)
})
