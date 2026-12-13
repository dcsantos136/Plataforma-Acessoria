import { reply,sha256 } from '../../_lib/auth.js'

const events=new Set(['landing','features','plans','simulation','vito_open','vito_chat','signup_click','signup_start','signup_done','app','workspace','pulse',
  'calendar','workouts','records','reports','feedback','conversations','integrations','calculator','athletes','running-week','administration'])
const channels=new Set(['google','instagram','facebook','linkedin','email','whatsapp','direto','outros'])
const media=new Set(['cpc','paid_social','email','social','display','referral'])
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const ok=()=>reply({ok:true})
export async function onRequestPost({request,env}){
  const url=new URL(request.url)
  if(request.headers.get('origin')!==url.origin)return reply({},403)
  const size=Number(request.headers.get('content-length'))
  if(!size||size>512||!/^application\/json\b/.test(request.headers.get('content-type')||''))return reply({},400)
  const data=await request.json().catch(()=>null)
  if(data?.version!==1)return reply({},400)
  const {event,id,medium,channel}=data
  const campaign=event==='campaign',erase=event==='erase'
  if(campaign?data.marketing!==true||!media.has(medium):
     typeof id!=='string'||!idPattern.test(id)||(!erase&&(data.analytics!==true||!events.has(event)||!channels.has(channel))))return reply({},400)
  const db=env.VITO_DB
  const scope=env.VITO_FREE==='production'?'prod':'preview'
  const now=Math.floor(Date.now()/1000),day=new Date().toISOString().slice(0,10)
  const visitor=campaign?null:await sha256(scope+':'+id)
  try{
    const bucket=await sha256(scope+':'+Math.floor(now/60)+':'+request.headers.get('cf-connecting-ip'))
    const hit=await db.prepare('INSERT INTO ephemeral(k,expires) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET n=n+1 WHERE n<90 RETURNING n').bind('aud:'+bucket,now+120).first()
    if(!hit)return reply({},429)
    if(erase){
      await db.prepare('DELETE FROM audience WHERE scope=? AND visitor=?').bind(scope,visitor).run()
      return ok()
    }
    const record=campaign?
      db.prepare('INSERT INTO counters(day,k,n) VALUES(?,?,1) ON CONFLICT(day,k) DO UPDATE SET n=n+1').bind(day,scope+':campaign:'+medium):
      db.prepare('INSERT INTO audience(scope,day,visitor,event,channel,first_seen,last_seen) VALUES(?,?,?,?,?,?,?) ON CONFLICT(scope,day,visitor,event) DO UPDATE SET last_seen=excluded.last_seen')
        .bind(scope,day,visitor,event,channel,now,now)
    await db.batch([record,
      db.prepare("DELETE FROM audience WHERE rowid IN (SELECT rowid FROM audience WHERE day<date('now','-29 days') LIMIT 100)"),
      db.prepare("DELETE FROM ephemeral WHERE k IN (SELECT k FROM ephemeral WHERE expires<=? LIMIT 30)").bind(now)])
    return ok()
  }catch{return reply({},503)}
}
