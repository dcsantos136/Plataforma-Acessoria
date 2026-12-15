import { reply,requireUser } from '../../_lib/auth.js'

export async function onRequestGet({request,env}){
  const {user,error}=await requireUser(request,env)
  if(error)return error
  const url=new URL(request.url)
  if(env.VITO_FREE!=='production'||!['vetrafit.com.br','www.vetrafit.com.br'].includes(url.hostname))return reply({},403)
  const allowed=await env.DB.prepare(`SELECT 1 AS ok FROM platform_admin a JOIN users u ON u.id=a.user_id
    WHERE a.slot=1 AND a.user_id=? AND u.email_verified_at IS NOT NULL AND u.email_normalized=?`)
    .bind(user.user_id,'administracao@vetrafit.com.br').first()
  if(!allowed)return reply({},403)
  if(url.searchParams.get('check')==='1')return reply({allowed:true})
  const days=Number(url.searchParams.get('days')||7)
  if(![1,7,30].includes(days))return reply({},400)
  const period='-'+(days-1)+' days'
  const db=env.VITO_DB
  const rows=async sql=>(await db.prepare(sql).bind(period).all()).results
  const window="scope='prod' AND day>=date('now',?)"
  const [accounts,summary,features,channels,series,stats,budget]=await Promise.all([
    env.DB.prepare(`SELECT count(*) AS total,count(CASE WHEN role='atleta' THEN 1 END) AS athletes,
      count(CASE WHEN role='treinador(a)' THEN 1 END) AS trainers,
      count(CASE WHEN date(created_at)>=date('now',?) THEN 1 END) AS registrations,
      (SELECT count(*) FROM assessments) AS teams,
      (SELECT count(DISTINCT user_id) FROM sessions WHERE expires_at>?) AS sessions FROM users`).bind(period,new Date().toISOString()).first(),
    db.prepare(`WITH people AS (SELECT visitor, count(DISTINCT day) AS days,max(last_seen) AS latest,
       min(CASE WHEN event='landing' THEN first_seen END) AS landing,
       max(CASE WHEN event='signup_start' THEN last_seen END) AS started,
       max(CASE WHEN event='signup_done' THEN last_seen END) AS finished,
       max(CASE WHEN event='vito_chat' THEN last_seen END) AS chat
       FROM audience WHERE ${window} GROUP BY visitor)
       SELECT count(*) AS visitors,count(CASE WHEN days>1 THEN 1 END) AS returning_count,
       count(CASE WHEN latest>=unixepoch()-300 THEN 1 END) AS online,
       count(CASE WHEN started>=landing THEN 1 END) AS leads,
       count(CASE WHEN finished>=landing THEN 1 END) AS converted,
       count(CASE WHEN finished>=chat THEN 1 END) AS assisted FROM people`).bind(period).first(),
    rows(`SELECT event AS name,count(DISTINCT visitor) AS n FROM audience WHERE ${window} AND event!='pulse' GROUP BY event ORDER BY n DESC`),
    rows(`WITH firsts AS (SELECT visitor,channel,row_number() OVER(PARTITION BY visitor ORDER BY first_seen) pos FROM audience WHERE ${window} AND event='landing')
      SELECT channel AS name,count(*) AS n FROM firsts WHERE pos=1 GROUP BY channel ORDER BY n DESC`),
    rows(`SELECT day AS name,count(DISTINCT visitor) AS n FROM audience WHERE ${window} GROUP BY day ORDER BY day`),
    rows("SELECT substr(k,6) AS name,sum(n) AS n FROM counters WHERE day>=date('now',?) AND k LIKE 'prod:%' GROUP BY k ORDER BY n DESC"),
    db.prepare("SELECT SUM(n) AS n FROM counters WHERE day=date('now') AND k IN ('reserved','reserved:chat','reserved:insight')").first()
  ])
  return reply({days,accounts,summary,features,channels,series,stats,budget:budget?.n||0,updatedAt:new Date().toISOString()})
}
