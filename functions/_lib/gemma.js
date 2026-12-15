export const MODEL = '@cf/google/gemma-4-26b-a4b-it'
export const gemma = env => env.VITO_PROVIDER === 'gemma'
export const enabled = env => env.ASSISTANT_PERSONAL_CONTEXT_ENABLED === 'true' &&
  (gemma(env) ? Boolean(env.VITO_AI && env.VITO_DB) : env.GEMINI_DATA_TIER === 'paid')
export const authorized = (env,stamp) => Boolean(stamp) && String(stamp).startsWith('cf1:') === gemma(env)

const limits = {public:2000,chat:5000,insight:2000}
export async function infer(db,ai,kind,messages,max_tokens) {
  const bytes = new TextEncoder().encode(JSON.stringify(messages)).length
  const amount = kind==='public' ? 20 : Math.ceil((bytes+256)*0.009091 + max_tokens*0.027273)
  if (!limits[kind] || bytes>18000 || !db || !ai) throw Error('unavailable')
  const day = new Date().toISOString().slice(0,10)
  const key = kind==='public'?'reserved':'reserved:'+kind
  const adjust = async n => db.prepare('UPDATE counters SET n=n+? WHERE day=? AND k=?').bind(n,day,key).run()
  const held = await db.prepare('INSERT INTO counters(day,k,n) VALUES(?,?,?) ON CONFLICT(day,k) DO UPDATE SET n=n+excluded.n WHERE n+excluded.n<=? RETURNING n')
    .bind(day,key,amount,limits[kind]).first()
  if (!held) throw Error('quota')
  let timer
  const start = Date.now()
  try {
    const out = await Promise.race([
      ai.run(MODEL,{messages,temperature:0.1,max_tokens,chat_template_kwargs:{enable_thinking:false}}),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),kind==='public'?9500:18000)})
    ])
    const input=Number(out.usage?.prompt_tokens), output=Number(out.usage?.completion_tokens)
    if(input>0 && output>0) await adjust(Math.ceil(input*0.009091+output*0.027273)-amount).catch(()=>{})
    const choice=out.choices?.[0]
    const text=String(choice?.message?.content ?? out.response ?? '').trim()
    if(!text || choice?.finish_reason==='length' || /<think>|<channel\||<\|channel/i.test(text)) throw Error('invalid')
    console.info('[vito]',{kind,ms:Date.now()-start,input,output})
    return {response:text,usage:out.usage}
  } finally {clearTimeout(timer)}
}

export function compact(c) {
  const session = x => x && ({
    date:x.date, prescribedDurationMinutes:x.prescribedDurationMinutes, prescribedDistanceKm:x.prescribedDistanceKm,
    actualDistanceKm:x.actualDistanceKm,actualDurationMinutes:x.actualDurationMinutes
  })
  return {history:c.history,agenda:c.agenda.filter(x=>x.status==='publicado').map(session),focused:session(c.focusedWorkout)}
}

export function grounded(text, facts) {
  const numbers = s => s.replace(/(\d),(?=\d)/g,'$1.').match(/\d+(?:\.\d+)?/g) || []
  const allowed = new Set(numbers(facts))
  return numbers(text).every(n=>allowed.has(n)) && !/aumente (?:o |a )?(?:volume|carga|intensidade)|diagnóstico é|https?:|<[^>]+>/i.test(text)
}
