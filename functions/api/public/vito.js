import { passages, retrieve, answer } from '../../../marketing/vito-base.mjs'

const MODEL='@cf/mistralai/mistral-small-3.1-24b-instruct'
const enc=new TextEncoder()
const reply=(obj,status=200)=>Response.json(obj,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}})
const safeTopics=new Set(['limite','desconhecido','planos','suporte','privacidade','entrar','saudacao','zepp','agradecimento','pagamento'])
const events=new Set(['sim','nao','cadastro','inicio','equipe','recursos','entrar','politica','planos'])
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text))),b=>b.toString(16).padStart(2,'0')).join('')
const count=(db,day,key,n=1)=>db.prepare('INSERT INTO counters(day,k,n) VALUES(?,?,?) ON CONFLICT(day,k) DO UPDATE SET n=n+excluded.n').bind(day,key,n)
async function bump(db,k,expires,limit){
  const row=await db.prepare('INSERT INTO ephemeral(k,expires) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET n=n+1 WHERE n<? RETURNING n').bind(k,expires,limit).first()
  return row?.n||limit+1
}
async function verified(token,secret,host){
  if(!secret||typeof token!=='string'||token.length>2048||!token)return false
  try {
    const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret,response:token}),signal:AbortSignal.timeout(4500)})
    const data=await r.json()
    return data.success===true&&data.hostname===host&&data.action==='vito_public'
  } catch {return false}
}
export async function compose(db,ai,match,day,now,stats,scope){
  if(!ai||match.topics.some(id=>safeTopics.has(id)))return {}
  // Só o vocabulário reconhecido e frases públicas entram no prompt. A saída é uma sequência de referências.
  const facts=passages(match), firstSize=passages({...match,topics:[match.topics[0]]}).length
  const messages=[
    {role:'system',content:'Você é Vito da Vetra. Componha uma resposta breve em pt-BR para o perfil e a intenção indicados. Use as frases fornecidas, em ordem natural, sem inventar. Retorne só JSON {"ids":[0,1]} com um ou dois índices distintos (base zero). Se houver dois assuntos, inclua uma frase de cada, principal primeiro.'},
    {role:'user',content:JSON.stringify({perfil:match.profile||'visitante',intencao:match.terms,assuntos:match.topics,frases:facts})}
  ]
  const payload=JSON.stringify(messages)
  if(enc.encode(payload).length>1600)return {}
  const key=scope+'rag3:'+await hash(payload)
  const cache=await db.prepare('SELECT n FROM ephemeral WHERE k=? AND expires>?').bind(key,now).first()
  if(cache)return {selection:String(cache.n).split('').map(n=>Number(n)-1),source:'cache'}
  // 1600 bytes + margem de 256 tokens de moldura, 48 de saída. Nunca reembolsar chamadas interrompidas.
  const reserved=await db.prepare("INSERT INTO counters(day,k,n) VALUES(?,'reserved',64) ON CONFLICT(day,k) DO UPDATE SET n=n+64 WHERE n<=7936 RETURNING n").bind(day).first()
  if(!reserved){stats.quota=1;return {}}
  let timer
  try {
    const output=await Promise.race([ai.run(MODEL,{messages,temperature:0.1,max_tokens:48}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),9500)})])
    stats.input=Number(output.usage?.prompt_tokens)||0
    stats.output=Number(output.usage?.completion_tokens)||0
    if(!stats.input)stats.unmetered=1
    const {ids}=JSON.parse(output.response.trim().replace(/^```(?:json)?\s*|\s*```$/g,''))
    if(!Array.isArray(ids)||ids.length<1||ids.length>2||new Set(ids).size!==ids.length||ids.some(i=>!Number.isInteger(i)||!facts[i])||ids[0]>=firstSize)throw new Error('invalid')
    if(match.topics.length===2&&(!ids[1]||ids[1]<firstSize))throw new Error('missing')
    const code=Number(ids.map(i=>i+1).join(''))
    await db.prepare('INSERT OR REPLACE INTO ephemeral(k,n,expires) VALUES(?,?,?)').bind(key,code,now+86400).run()
    return {selection:ids,source:'mistral'}
  } catch {stats.failed=1;return {}} finally {clearTimeout(timer)}
}
async function handle(request,{db,ai,site,secret,scope}){
  const started=Date.now(), now=Math.floor(started/1000), day=new Date(started).toISOString().slice(0,10)
  const url=new URL(request.url)
  if(request.headers.get('Origin')!==url.origin||!/^application\/json\b/i.test(request.headers.get('content-type')||''))return reply({},403)
  const size=Number(request.headers.get('content-length'))
  if(!size||size>4096)return reply({},413)
  const data=await request.json().catch(()=>null)
  if(!data||typeof data!=='object'||Array.isArray(data))return reply({},400)
  const {event,receipt,message}=data
  if(event){
    if(data.analytics!==true)return reply({ok:false})
    if(!events.has(event)||typeof receipt!=='string'||!/^[-a-f0-9]{36}$/.test(receipt))return reply({},400)
  } else if(typeof message!=='string'||!message.trim()||message.length>320)return reply({},400)
  const context={profile:typeof data.context?.profile==='string'?data.context.profile:'',last:typeof data.context?.last==='string'?data.context.last:''}
  const match=event?null:retrieve(message,context)
  const local=()=>reply(event?{}:{...answer(match),source:'local'})
  if(!db)return local()
  try {
    const minute=Math.floor(now/60)
    const ip=request.headers.get('cf-connecting-ip')||'unknown'
    const bucket=scope+'r:'+await hash(minute+'|'+ip)
    if(event){
      if(await bump(db,'evt:'+bucket,now+120,28)>28)return reply({},429)
      const kind=['sim','nao'].includes(event)?'vote':'click'
      const once=await db.prepare('DELETE FROM ephemeral WHERE k=? AND expires>? RETURNING n').bind(scope+kind+':'+receipt,now).first()
      if(once)await count(db,day,scope+'event:'+event).run()
      return reply({ok:!!once})
    }
    const hits=await bump(db,bucket,now+120,14)
    if(hits>14)return reply({limit:true},429)
    if(hits>7||request.cf?.botManagement?.score<20){
      if(!site||!secret)return reply({limit:true},429)
      if(!await verified(data.token,secret,url.hostname))return reply({site},429)
    }
    const stats={messages:1,['topic:'+match.topics[0]]:1}
    if(data.start===true)stats.conversations=1
    if(match.topics[0]==='desconhecido')stats.unanswered=1
    const {selection,source='local'}=await compose(db,ai,match,day,now,stats,scope)
    const response=answer(match,selection)
    if(data.analytics!==true){
      const operational=Object.entries(stats).filter(([k])=>['input','output','unmetered','failed','quota'].includes(k))
      await db.batch([...operational.map(([k,n])=>count(db,day,scope+k,n)),
        db.prepare('DELETE FROM ephemeral WHERE k IN (SELECT k FROM ephemeral WHERE expires<=? LIMIT 20)').bind(now)])
      return reply({...response,source})
    }
    const id=crypto.randomUUID()
    stats[source]=1
    stats.ms=Date.now()-started
    const batch=Object.entries(stats).map(([k,n])=>count(db,day,scope+k,n))
    for(const kind of ['vote','click'])batch.push(db.prepare('INSERT INTO ephemeral(k,expires) VALUES(?,?)').bind(scope+kind+':'+id,now+1800))
    batch.push(db.prepare('DELETE FROM ephemeral WHERE k IN (SELECT k FROM ephemeral WHERE expires<=? LIMIT 20)').bind(now))
    await db.batch(batch)
    return reply({...response,source,receipt:id})
  }catch{return local()}
}
// Nenhum cookie, chave Gemini, binding de usuários ou módulo de autenticação é repassado.
export function onRequestPost({request,env}){
  const host=new URL(request.url).hostname
  const production=env.VITO_FREE==='production' && ['vetrafit.com.br','www.vetrafit.com.br'].includes(host)
  const preview=env.VITO_FREE==='preview' && host.endsWith('.plataforma-acessoria.pages.dev')
  // O orçamento é único para a conta. Cache, recibos, limites por IP e métricas ficam separados.
  return handle(request,{
    scope:production?'prod:':'',
    db:production||preview?env.VITO_DB:null,
    ai:production||preview?env.VITO_AI:null,
    site:production?env.TURNSTILE_SITE_KEY:env.VITO_TURNSTILE_SITE,
    secret:production?env.TURNSTILE_SECRET_KEY:env.VITO_TURNSTILE_SECRET
  })
}
