import {ensureFitSchema,fitCollector} from "./zepp-fit.js";
import { openToken, sealToken } from "./wearables.js";
import { readWorkoutFile } from "../../assets/workout-files.js";
import { panelToday, shiftPanelDate } from "./panel.js";

const API = "https://api-open.zepp.com";
export const zeppNow = () => Math.floor(Date.now()/1000);
export const zeppConfigured = env => Boolean(env.ZEPP_CLIENT_ID && env.ZEPP_CLIENT_SECRET &&
  env.WEARABLES_ENCRYPTION_KEY);
export const zeppWebhookConfigured = env => zeppConfigured(env) && /^[a-zA-Z0-9_-]{32,128}$/.test(env.ZEPP_WEBHOOK_KEY || "");
export const zeppFitEnabled = env => zeppWebhookConfigured(env) && env.ZEPP_ACTIVITY_FIT_ENABLED === "true";
export const zeppCallback = env => env.APP_BASE_URL + "/api/athlete/integrations/zepp/callback";

export async function zeppToken(env, fields, refresh) {
  const headers = { accept:"application/json", "content-type":"application/x-www-form-urlencoded" };
  if (refresh) headers.authorization = "Bearer " + refresh;
  const response = await fetch("https://auth.zepp.com/v2/oauth2/" + (refresh ? "refresh_token" : "access_token"), {
    method:"POST",redirect:"manual",signal:AbortSignal.timeout(12000),headers,
    body:new URLSearchParams({client_id:env.ZEPP_CLIENT_ID,client_secret:env.ZEPP_CLIENT_SECRET,...fields}),
  });
  if (!response.ok) {
    const reason = (await response.json().catch(()=>null))?.error;
    const stage = ["invalid_client","invalid_grant","invalid_request","unauthorized_client"].includes(reason)
      ? reason.replace("_","-") : "http-"+response.status;
    throw Object.assign(new Error("Falha na autorização Zepp."),{stage,expired:[400,401].includes(response.status)});
  }
  const data = await response.json().catch(()=>null) || {};
  const expires = Number(data.expires_in);
  if (typeof data.access_token !== "string" || !data.access_token || !Number.isFinite(expires) || expires <= 0 ||
      (!refresh && (typeof data.refresh_token !== "string" || !data.refresh_token))) throw Object.assign(new Error("Resposta de autorização Zepp inválida."),{
        stage:!data.access_token?"response":!data.refresh_token?"refresh":"expiry"
      });
  return { access:data.access_token, refresh:data.refresh_token || refresh, expires:zeppNow()+Math.floor(expires), accountId:String(data.user_id ?? data.userId ?? "") };
}

export async function zeppAccess(env, connection, force = false) {
  if (!force && connection.expires_at > zeppNow()+60) return openToken(env,connection.access_enc);
  const previous = await openToken(env,connection.refresh_enc);
  const token = await zeppToken(env,{grant_type:"refresh_token",refresh_token:previous},previous);
  const [access, refresh] = await Promise.all([sealToken(env,token.access),sealToken(env,token.refresh)]);
  const updated = await env.DB.prepare(`UPDATE zepp_connections SET access_enc=?,refresh_enc=?,expires_at=?
    WHERE id=? AND refresh_enc=?`).bind(access,refresh,token.expires,connection.id,connection.refresh_enc).run();
  if (updated.meta.changes) { Object.assign(connection,{access_enc:access,refresh_enc:refresh,expires_at:token.expires});return token.access; }
  const latest = await env.DB.prepare("SELECT access_enc FROM zepp_connections WHERE id=?").bind(connection.id).first();
  if (!latest) throw new Error("A conexão Zepp foi encerrada.");
  return openToken(env,latest.access_enc);
}

export const zeppFetch = (url, access, options = {}) => fetch(url,{
  ...options,headers:{...options.headers,authorization:"Bearer "+access},redirect:"manual",
  signal:AbortSignal.timeout(options.method === "POST" ? 12000 : 60000),
});

export function zeppPullUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.origin === API && !url.username && !url.password && !url.hash &&
        url.pathname === "/api/activity/file" && url.searchParams.get("id") && url.searchParams.get("token")) return value;
  } catch { return null; }
  return null;
}

export async function readLimited(request, maxBytes) {
  if (Number(request.headers.get("content-length")) > maxBytes || !request.body) throw new Error("Conteúdo Zepp inválido.");
  const reader = request.body.getReader();
  const parts = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > maxBytes) {
        await reader.cancel();
        throw new Error("Conteúdo Zepp acima do limite.");
      }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  return new Blob(parts);
}

export async function receiveZeppEvents(env, events) {
  const now = zeppNow();
  if(zeppFitEnabled(env))await ensureFitSchema(env.DB);
  const statements = [];
  const connections = new Set();
  for (const event of events) {
    if (!event || typeof event !== "object") continue;
    if (event.eventType === "authorizationChange" && event.changeType === "delete" &&
        typeof event.userId === "string" && Number.isSafeInteger(event.eventTime)) {
      statements.push(env.DB.prepare("DELETE FROM zepp_connections WHERE zepp_user_id=? AND connected_at<=?")
        .bind(event.userId,Math.floor(event.eventTime/1000)));
      continue;
    }
    if (!zeppFitEnabled(env) || !Array.isArray(event.activityFiles)) continue;
    for (const item of event.activityFiles) {
      const url = zeppPullUrl(item?.callbackURL);
      if (!url || item.fileType !== "FIT" || typeof item.userId !== "string" ||
          typeof item.summaryId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(item.summaryId)) continue;
      const connection = await env.DB.prepare("SELECT id FROM zepp_connections WHERE zepp_user_id=?").bind(item.userId).first();
      if (!connection) continue;
      statements.push(env.DB.prepare(`INSERT INTO zepp_activities (id,connection_id,summary_id,pull_enc,received_at)
        SELECT ?,id,?,?,? FROM zepp_connections WHERE id=?
        ON CONFLICT(connection_id,summary_id) DO UPDATE SET pull_enc=excluded.pull_enc,received_at=excluded.received_at,
        attempts=0,lease_until=0,lease_id=NULL
        WHERE NOT EXISTS (SELECT 1 FROM zepp_fit_data WHERE activity_id=zepp_activities.id AND part=0) AND zepp_activities.lease_until<=?
        AND (zepp_activities.pull_enc IS NULL OR zepp_activities.received_at<?)`)
        .bind(crypto.randomUUID(),item.summaryId,await sealToken(env,url),now,connection.id,now,now-86400));
      connections.add(connection.id);
    }
  }
  if (statements.length) await env.DB.batch(statements);
  return [...connections];
}

export async function syncZepp(env, connectionId, limit = 5, interactive = false) {
  if(!zeppFitEnabled(env))return;
  const db = env.DB;
  await ensureFitSchema(db);
  const connection = await db.prepare("SELECT * FROM zepp_connections WHERE id=?").bind(connectionId).first();
  if (!connection) return;
  let access;
  for (let i=0;i<limit;i++) {
    const now = zeppNow();
    if (!access) {
      const pending = await db.prepare(`SELECT 1 FROM zepp_activities
        WHERE connection_id=? AND pull_enc IS NOT NULL AND lease_until<=? AND received_at>?`).bind(connectionId,now,now-86400).first();
      if (!pending) return;
      access = await zeppAccess(env,connection);
    }
    const lease = crypto.randomUUID();
    const event = await db.prepare(`UPDATE zepp_activities SET lease_until=?,lease_id=?,attempts=attempts+1
      WHERE id=(SELECT id FROM zepp_activities WHERE connection_id=? AND pull_enc IS NOT NULL
        AND lease_until<=? AND received_at>? ORDER BY received_at LIMIT 1)
      RETURNING id,pull_enc,attempts`).bind(now+120,lease,connectionId,now,now-86400).first();
    if (!event) return;

    let discard = false;
    try {
      const url = zeppPullUrl(await openToken(env,event.pull_enc));
      if (!url) { discard = true; throw new Error("URL Zepp inválida."); }
      let response = await zeppFetch(url,access,{headers:{accept:"application/octet-stream"}});
      if (response.status === 401) {
        access = await zeppAccess(env,connection,true);
        response = await zeppFetch(url,access,{headers:{accept:"application/octet-stream"}});
      }
      if (!response.ok) {
        discard = [400,404,410].includes(response.status);
        throw Object.assign(new Error("Zepp não conseguiu entregar a atividade."),{expired:response.status===401});
      }
      discard = true; // Zepp's successful download consumes the single-use URL.
      const fit = await readLimited(response,12*1024*1024);
      const collector=fitCollector();
      const summary = await readWorkoutFile(new File([fit],"zepp.fit"),collector);
      const metrics=await collector.finish();
      const writes=metrics.chunks.map((chunk,part)=>db.prepare(`INSERT INTO zepp_fit_data(activity_id,part,summary,payload)
        SELECT id,?,?,? FROM zepp_activities WHERE id=? AND lease_id=?`)
        .bind(part,part===0?metrics.summary:null,chunk,event.id,lease));
      writes.push(db.prepare(`UPDATE zepp_activities SET started_at=COALESCE(started_at,?),sport=COALESCE(sport,?),
        duration_seconds=COALESCE(duration_seconds,?),distance_meters=COALESCE(distance_meters,?),
        pull_enc=NULL,lease_id=NULL,lease_until=0 WHERE id=? AND lease_id=?`)
        .bind(summary.startedAt,summary.sport,summary.durationSeconds,summary.distanceMeters,event.id,lease));
      await db.batch(writes);
    } catch (error) {
      const retry = Math.min(3600,15*2**Math.min(event.attempts,8));
      await db.prepare(`UPDATE zepp_activities SET pull_enc=CASE WHEN ? THEN NULL ELSE pull_enc END,
        lease_id=NULL,lease_until=? WHERE id=? AND lease_id=?`).bind(Number(discard),zeppNow()+retry,event.id,lease).run();
      if(interactive)throw error;
    }
  }
}

async function zeppWorkoutId(sessionId) {
  // Stable across retries and safely representable as a JavaScript integer.
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sessionId)));
  let id = 0;
  for (let i=0;i<6;i++) id = id*256+digest[i];
  return id || 1;
}

async function toZeppWorkout(session, zones, snapshot) {
  const original = Array.isArray(snapshot?.sessions) ? snapshot.sessions.find(item => item?.date === session.workout_date) : null;
  if (original?.loadSplit?.unit !== "min") {
    throw new Error("O envio ao Zepp exige sessões planejadas por tempo. Revise a divisão semanal antes de sincronizar.");
  }
  const byName = name => zones.find(item => item?.name === name);
  const paceTarget = (name,order,intensity="ACTIVE") => {
    const zone = byName(name);
    const fast = Number(zone?.paceFastSecondsPerKm),slow = Number(zone?.paceSlowSecondsPerKm);
    if (!Number.isFinite(fast) || fast <= 0 || !Number.isFinite(slow) || slow <= fast) return null;
    return {type:"WorkoutStep",stepOrder:order,intensity,durationType:"TIME",durationValue:0,
      targetType:"PACE_LAP",targetValueLow:fast,targetValueHigh:slow};
  };
  const withDuration = (step,minutes) => step && Number.isFinite(minutes) && minutes > 0
    ? {...step,durationValue:minutes*60} : null;
  const easyPaceTarget = (order,intensity="ACTIVE") => {
    const fastest = Number(byName("Z2")?.paceFastSecondsPerKm),slowest = Number(byName("Z1")?.paceSlowSecondsPerKm);
    if (!Number.isFinite(fastest) || fastest <= 0 || !Number.isFinite(slowest) || slowest <= fastest) return null;
    return {type:"WorkoutStep",stepOrder:order,intensity,durationType:"TIME",durationValue:0,
      targetType:"PACE_LAP",targetValueLow:fastest,targetValueHigh:slowest};
  };
  let steps = [];
  if (session.intensity_type === "pace") {
    const fast = Number(session.pace_fast_seconds_per_km),slow = Number(session.pace_slow_seconds_per_km);
    if (Number.isFinite(fast) && fast > 0 && Number.isFinite(slow) && slow > fast) {
      steps = [{type:"WorkoutStep",stepOrder:1,intensity:"ACTIVE",durationType:"TIME",
        durationValue:Number(session.duration_minutes)*60,targetType:"PACE_LAP",targetValueLow:fast,targetValueHigh:slow}];
    }
  } else {
    const name = original?.intensityType === "zone" && typeof original.zone === "string" ? original.zone :
      session.session_type === "quality" && /Z4/.test(session.blocks_text) && /Z4/.test(session.intensity_text) ? "Z4" :
      session.session_type === "continuous" && /Z3/.test(session.blocks_text) && /Z3/.test(session.intensity_text) ? "Z3" :
      session.session_type === "easy" && /Z2/.test(session.blocks_text) ? "Z2" : null;
    const number = "([0-9]+(?:[.,][0-9]+)?)";
    if (original?.loadSplit?.unit === "min" && session.session_type === "quality") {
      const match = String(session.blocks_text).match(new RegExp("Aquecimento:\\s*"+number+"\\s*min.*bloco principal:\\s*6\\s*[×x]\\s*\\(\\s*"+number+"\\s*min.*?\\+\\s*"+number+"\\s*min.*\\);\\s*desaquecimento:\\s*"+number+"\\s*min","i"));
      if (match) {
        const [warm,work,recovery,cool] = match.slice(1).map(value => Number(value.replace(",",".")));
        if (Math.abs(warm+6*(work+recovery)+cool-Number(session.duration_minutes))>0.01) {
          throw new Error("A soma dos blocos intervalados não corresponde à duração publicada. Ajuste os blocos antes de enviar ao Zepp.");
        }
        const warmStep=withDuration(easyPaceTarget(1,"WARMUP"),warm);
        const workStep=withDuration(paceTarget("Z4",1,"INTERVAL"),work);
        const recoveryStep=withDuration(paceTarget("Z1",2,"RECOVERY"),recovery);
        const coolStep=withDuration(paceTarget("Z1",3,"COOLDOWN"),cool);
        if (!warmStep || !workStep || !recoveryStep || !coolStep) {
          throw new Error("As zonas de ritmo não estão completas para montar aquecimento, tiros, recuperações e desaquecimento.");
        }
        steps=[warmStep,
          {type:"WorkoutRepeatStep",stepOrder:2,repeatType:"REPEAT_UNTIL_STEPS_CMPLT",repeatValue:6,
            steps:[workStep,recoveryStep].map(({type,stepOrder,intensity,durationType,durationValue,targetType,targetValueLow,targetValueHigh})=>
              ({type,stepOrder,intensity,durationType,durationValue,targetType,targetValueLow,targetValueHigh})),description:"6 repetições"},coolStep];
      } else throw new Error("O treino intervalado não tem blocos compatíveis com o Zepp. Revise aquecimento, tiros, recuperações e desaquecimento.");
    } else if (original?.loadSplit?.unit === "min" && session.session_type === "continuous") {
      const match = String(session.blocks_text).match(new RegExp("Parte inicial:\\s*"+number+"\\s*min.*bloco de limiar:\\s*"+number+"\\s*min.*desaquecimento:\\s*"+number+"\\s*min","i"));
      if (match) {
        const [start,threshold,cool] = match.slice(1).map(value => Number(value.replace(",",".")));
        if (Math.abs(start+threshold+cool-Number(session.duration_minutes))>0.01) {
          throw new Error("A soma dos blocos contínuos não corresponde à duração publicada. Ajuste os blocos antes de enviar ao Zepp.");
        }
        const startStep=withDuration(paceTarget("Z2",1,"WARMUP"),start);
        const thresholdStep=withDuration(paceTarget("Z3",2,"INTERVAL"),threshold);
        const coolStep=withDuration(easyPaceTarget(3,"COOLDOWN"),cool);
        if (!startStep || !thresholdStep || !coolStep) {
          throw new Error("As zonas de ritmo não estão completas para montar a sessão contínua.");
        }
        steps=[startStep,thresholdStep,coolStep];
      } else throw new Error("A corrida contínua não tem blocos compatíveis com o Zepp. Revise parte inicial, limiar e desaquecimento.");
    }
    if (!steps.length) {
      const target = session.intensity_type === "pace" ? null : name === "Z1/Z2" ? easyPaceTarget(1) : paceTarget(name,1);
      if (target) steps=[{...target,durationValue:Number(session.duration_minutes)*60}];
    }
  }
  const validStep = step => step?.type === "WorkoutRepeatStep"
    ? Number.isInteger(step.repeatValue) && step.repeatValue > 0 && Array.isArray(step.steps) && step.steps.length > 0 && step.steps.every(validStep)
    : step?.type === "WorkoutStep" && Number.isFinite(step.durationValue) && step.durationValue > 0 &&
      Number.isFinite(step.targetValueLow) && Number.isFinite(step.targetValueHigh) && step.targetValueLow > 0 &&
      step.targetValueHigh >= step.targetValueLow;
  if (!steps.length || !steps.every(validStep)) {
    throw new Error("Há uma sessão sem faixa de ritmo estruturada. Revise a zona ou informe o ritmo manual antes de enviar ao Zepp.");
  }
  const detail = [session.session_type === "quality" || session.session_type === "continuous" ? session.blocks_text : "",
    session.intensity_text,session.notes].map(value => String(value || "").trim()).filter(Boolean).join("\n\n").slice(0,3000);
  const workoutId = await zeppWorkoutId(session.id);
  if (!workoutId) throw new Error("Não foi possível preparar o identificador de uma sessão para o Zepp.");
  return {
    workoutId,
    workoutDate: session.workout_date,
    sport: "RUNNING",
    workoutName: String(session.title || "Treino de corrida").slice(0,80),
    description: detail,
    steps,
  };
}

export async function pushZeppTrainingWeek(env, connection, athleteId) {
  if(connection.user_id!==athleteId)throw new Error("Conexão Zepp inválida para este atleta.");
  const startDate = panelToday();
  const endDate = shiftPanelDate(startDate,6);
  const {results=[]} = await env.DB.prepare(`WITH ranked AS (
      SELECT s.id,s.workout_date,s.session_type,s.title,s.duration_minutes,s.blocks_text,s.intensity_type,
        s.intensity_text,s.pace_fast_seconds_per_km,s.pace_slow_seconds_per_km,s.notes,
        p.version,p.zones_json,p.snapshot_json,
        COUNT(*) OVER(PARTITION BY s.workout_date) AS same_day
      FROM running_publication_sessions s
      JOIN running_publications p ON p.id=s.publication_id AND p.athlete_id=s.athlete_id AND p.trainer_id=s.trainer_id
      WHERE s.athlete_id=? AND s.workout_date BETWEEN ? AND ? AND p.published_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=p.trainer_id
          AND ta.athlete_id=p.athlete_id AND ta.status='active')
        AND NOT EXISTS (SELECT 1 FROM running_publications newer WHERE newer.athlete_id=p.athlete_id
          AND newer.trainer_id=p.trainer_id AND newer.week_start=p.week_start AND newer.version>p.version AND newer.published_at IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM running_session_reports r WHERE r.session_id=s.id)
    ) SELECT * FROM ranked ORDER BY workout_date`).bind(athleteId,startDate,endDate).all();
  if(results.some(row=>row.same_day>1))throw new Error("Há mais de uma sessão no mesmo dia. Revise a agenda antes de enviar ao Zepp.");
  let workouts;
  try {
    workouts = await Promise.all(results.map(async session => {
      try { return await toZeppWorkout(session,JSON.parse(session.zones_json || "[]"),JSON.parse(session.snapshot_json || "{}")); }
      catch (error) { throw new Error(String(session.title || "Sessão")+": "+(error instanceof Error ? error.message : "não foi possível preparar o treino.")); }
    }));
  } catch (error) {
    throw error instanceof Error ? error : new Error("Não foi possível preparar os treinos para o Zepp.");
  }
  if (new Set(workouts.map(workout => workout.workoutId)).size !== workouts.length) {
    throw new Error("Não foi possível gerar identificadores únicos para esta semana do Zepp.");
  }
  if (!workouts.length) return {startDate,endDate,count:0};
  return deliverZepp(env,connection,startDate,endDate,workouts)
}

// Narrow date range: never replace a week with a partial Studio payload.
export async function pushStudioZepp(env,connection,x){
  const date=x.date
  const workout=await toZeppWorkout({id:x.id,workout_date:date,title:x.title,duration_minutes:x.minutes,
    intensity_type:"pace",pace_fast_seconds_per_km:x.fast,pace_slow_seconds_per_km:x.slow,
    intensity_text:x.pace,notes:x.prescription},[],{sessions:[{date,loadSplit:{unit:"min"}}]})
  return deliverZepp(env,connection,date,date,[workout])
}
async function deliverZepp(env,connection,startDate,endDate,workouts){
  const send = access => zeppFetch("https://api-open.zepp.com/users/-/workouts?version=2.0.0",access,{
    method:"POST",headers:{"content-type":"application/json",accept:"application/json"},
    body:JSON.stringify({startDate,endDate,workouts}),
  });
  let response=await send(await zeppAccess(env,connection));
  if(response.status===401) response=await send(await zeppAccess(env,connection,true));
  if(response.status===401) throw Object.assign(new Error("Renove a autorização do Zepp."),{expired:true});
  if(response.status===403) throw new Error("O Zepp não autorizou o envio. Confira a permissão Workout Data.");
  let result;
  try { result = await response.json(); } catch { throw new Error("O Zepp respondeu em formato inválido ao receber os treinos."); }
  if (!response.ok || result?.code !== 1) {
    throw new Error("O Zepp não confirmou o envio dos treinos. Confira a autorização de Workout Data e tente novamente.");
  }
  return {startDate,endDate,count:workouts.length};
}
