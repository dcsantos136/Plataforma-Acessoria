import {ensureWearables} from "../../../_lib/wearable-schema.js";
import {requireUser,reply,sameOrigin,sha256,randomToken,rateLimit} from "../../../_lib/auth.js";
import {normalizeRun} from "../../../_lib/normalized-run.js";
async function readBody(request){
 const reader=request.body?.getReader();
 if(!reader||Number(request.headers.get("content-length"))>65536)throw new Error();
 let bytes=0;
 const parts=[];
 try{
   while(true){
     const {value,done}=await reader.read();
     if(done)break;
     if((bytes+=value.length)>65536){await reader.cancel();throw new Error();}
     parts.push(value);
   }
 }finally{reader.releaseLock();}
 return JSON.parse(await new Blob(parts).text());
}
import {history,candidates} from "../../../_lib/run-history.js";

const provider="apple-health";
const bad=(error="Dados inválidos.",status=400)=>reply({error},status);
const denied=()=>bad("Pareamento inválido ou expirado.",401);
const audit=(db,id,event,n=0)=>db.prepare("INSERT INTO wearable_sync_logs(athlete,provider,event,received) VALUES(?,?,?,?)").bind(id,provider,event,n);
const clean=db=>db.prepare("DELETE FROM wearable_sync_logs WHERE occurred<unixepoch()-7776000").bind();
const only=(obj,keys)=>Object.keys(obj).every(k=>keys.includes(k));

export async function onRequest({request,env,params}){
 const action=params.action,db=env.DB;
 const enabled=env.APPLE_HEALTH_PILOT==="true"||(env.APPLE_HEALTH_PILOT==null&&new URL(request.url).origin==="https://vetrafit.com.br");
 if(action==="availability"&&request.method==="GET")return reply({enabled});
 if(!enabled)return bad("Piloto indisponível.",404);
 if(new URL(request.url).protocol!=="https:"&&!["localhost","127.0.0.1"].includes(new URL(request.url).hostname))return denied();
 if(action==="roster"&&request.method==="GET"){
   const {user,error}=await requireUser(request,env,"treinador(a)");
   if(error)return error;
   await ensureWearables(db);
   const {results}=await db.prepare(`SELECT u.id,u.name,l.last_sync,l.token_end>unixepoch() connected
     FROM trainer_athletes t JOIN users u ON u.id=t.athlete_id JOIN wearable_links l ON l.athlete=u.id
     WHERE t.trainer_id=? AND t.status='active' AND l.provider='apple-health' AND l.share_from IS NOT NULL
     ORDER BY l.last_sync DESC LIMIT 100`).bind(user.user_id).all();
   return reply({athletes:results});
 }
 if(action==="status"&&request.method==="GET"){
   const {user,error}=await requireUser(request,env);
   if(error)return error;
   const other=new URL(request.url).searchParams.get("athlete");
   if(other?user.role!=="treinador(a)":user.role!=="atleta")return bad("Sem acesso.",403);
   await ensureWearables(db);
   return history(db,other||user.user_id,other?user.user_id:null);
 }
 if(request.method!=="POST")return bad("Método inválido.",405);
 if(!["connect","disconnect","delete","match","pair","sync","rotate"].includes(action))return bad("Operação desconhecida.",404);
 if(!await rateLimit(env,request,"watch-"+action,action==="pair"?8:40,600))return bad("Aguarde antes de repetir.",429);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")||""))return bad("Envie JSON.",415);
 let body;
 try{body=await readBody(request);}catch{return bad();}
 if(!body||Array.isArray(body)||typeof body!=="object")return bad();
 if(action==="pair"){
   if(typeof body.code!=="string"||!only(body,["code"])||!/^[-_A-Za-z0-9]{22}$/.test(body.code))return denied();
   const token=randomToken();
   const row=await db.prepare(`UPDATE wearable_links SET pair_hash=NULL,pair_end=NULL,token_hash=?,token_end=unixepoch()+7776000
     WHERE provider=? AND pair_hash=? AND pair_end>unixepoch() AND consent_at IS NOT NULL
     AND athlete IN(SELECT id FROM users WHERE role='atleta') RETURNING athlete`)
     .bind(await sha256(token),provider,await sha256(body.code)).first();
   if(!row)return denied();
   await audit(db,row.athlete,"paired").run();
   return reply({token,expiresIn:7776000});
 }
 if(action==="sync"){
   const bearer=/^Bearer ([-_A-Za-z0-9]{43})$/.exec(request.headers.get("authorization")||"");
   if(!bearer)return denied();
   const hash=await sha256(bearer[1]);
   const link=await db.prepare(`SELECT athlete FROM wearable_links JOIN users ON users.id=athlete WHERE provider=? AND token_hash=? AND token_end>unixepoch() AND role='atleta' AND consent_at IS NOT NULL`).bind(provider,hash).first();
   if(!link)return denied();
   if(!await rateLimit(env,request,"watch-account-"+link.athlete,15,600))return bad("Aguarde antes de repetir.",429);
   const id=link.athlete,days=body.days??7;
   if(!only(body,["days","activities"])||!Number.isInteger(days)||days<1||days>30||!Array.isArray(body.activities)||body.activities.length>25)return bad();
   let runs;
   try{runs=await Promise.all(body.activities.map(a=>normalizeRun(a,days)));}catch{
     await audit(db,id,"invalid").run();return bad("Confira a corrida, as unidades e as datas.",422);
   }
   const writes=runs.map(({key,...run})=>{
     const day=new Date(Date.parse(run.startedAt)-10800000).toISOString().slice(0,10);
     return db.prepare(`INSERT INTO wearable_runs(id,athlete,provider,identity_key,started,day,metrics)
       SELECT ?,athlete,provider,?,?,?,? FROM wearable_links WHERE athlete=? AND provider=? AND token_hash=? AND token_end>unixepoch()
       ON CONFLICT DO NOTHING`).bind(crypto.randomUUID(),key,run.startedAt,day,JSON.stringify(run),id,provider,hash);
   });
   const results=await db.batch([...writes,clean(db),db.prepare("UPDATE wearable_links SET last_sync=unixepoch() WHERE athlete=? AND provider=? AND token_hash=? AND token_end>unixepoch()").bind(id,provider,hash),
     db.prepare("INSERT INTO wearable_sync_logs(athlete,provider,event,received) SELECT athlete,provider,'sync',? FROM wearable_links WHERE athlete=? AND provider=? AND token_hash=?").bind(runs.length,id,provider,hash)]);
   if(!results.at(-2).meta.changes)return denied();
   const imported=results.slice(0,runs.length).reduce((n,r)=>n+r.meta.changes,0);
   return reply({ok:true,imported,repeated:runs.length-imported});
 }
 if(!await sameOrigin(request,env))return bad("Origem inválida.",403);
 const {user,error}=await requireUser(request,env,"atleta");
 if(error)return error;
 const id=user.user_id;
 await ensureWearables(db);
 if(action==="connect"||action==="rotate"){
   if(body.consent!==true||typeof body.share!=="boolean"||!only(body,["consent","share"]))return bad("Confirme a autorização.");
   const code=randomToken(16);
   await db.batch([db.prepare(`INSERT INTO wearable_links(athlete,provider,consent_at,share_from,pair_hash,pair_end)
     VALUES(?,?,unixepoch(),CASE WHEN ? THEN unixepoch() END,?,unixepoch()+600)
     ON CONFLICT(athlete,provider) DO UPDATE SET consent_at=excluded.consent_at,share_from=excluded.share_from,
     pair_hash=excluded.pair_hash,pair_end=excluded.pair_end,token_hash=NULL,token_end=NULL`).bind(id,provider,+body.share,await sha256(code)),
     audit(db,id,body.share?"consent-shared":"consent-private"),clean(db)]);
   return reply({code,expiresIn:600});
 }
 if(action==="match"){
   if(typeof body.id!=="string"||typeof body.target!=="string"||!only(body,["id","target"]))return bad();
   const run=await db.prepare("SELECT * FROM wearable_runs WHERE id=? AND athlete=? AND provider=?").bind(body.id,id,provider).first();
   if(!run)return bad("Atividade não encontrada.",404);
   if(body.target!=="extra"&&!(await candidates(db,id,run.day,run.day)).some(w=>w.target===body.target))return bad("Treino indisponível.",409);
   const result=await db.prepare(`UPDATE OR IGNORE wearable_runs SET target=? WHERE id=? AND athlete=? AND target IS NULL`).bind(body.target,run.id,id).run();
   if(!result.meta.changes)return bad("Associação já registrada.",409);
   await audit(db,id,"match").run();
   return reply({ok:true});
 }
 if(body.confirm!==true||!only(body,["confirm"]))return bad();
 const sql=action==="delete"?"DELETE FROM wearable_links":"UPDATE wearable_links SET consent_at=NULL,share_from=NULL,pair_hash=NULL,pair_end=NULL,token_hash=NULL,token_end=NULL";
 await db.batch([db.prepare(sql+" WHERE athlete=? AND provider=?").bind(id,provider),audit(db,id,action),clean(db)]);
 return reply({ok:true});
}
