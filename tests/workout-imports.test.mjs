import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { fitCrc, readWorkoutFile } from "../assets/workout-files.js";
import { onRequestPost as importWorkout } from "../functions/api/athlete/workout-imports.js";
import { onRequestGet as workoutList, onRequestPatch as correctWorkout } from "../functions/api/athlete/workouts.js";
import { onRequestGet as workoutDetail } from "../functions/api/workout-detail.js";
import { onRequestPost as stravaLink } from "../functions/api/athlete/integrations.js";
import { sha256 } from "../functions/_lib/auth.js";

import { onRequestGet as zeppGet } from "../functions/api/athlete/integrations/zepp.js";
import { onRequestGet as zeppCallback } from "../functions/api/athlete/integrations/zepp/callback.js";
import { onRequestPost as zeppWebhook } from "../functions/api/webhooks/zepp/[key].js";
import { zeppPullUrl } from "../functions/_lib/zepp.js";

const startedAt = "2026-01-02T01:30:00.000Z";

function fitActivity(littleEndian, withDistance, date=startedAt) {
  const fields = [2,4,0x86,5,1,0,8,4,0x86,...(withDistance ? [9,4,0x86] : [])];
  const data = Uint8Array.from([
    0x60,0,Number(!littleEndian),littleEndian ? 18 : 0,littleEndian ? 0 : 18,
    fields.length/3,...fields,1,0,2,0,0,
    ...new Uint8Array(withDistance ? 15 : 11),
  ]);
  const view = new DataView(data.buffer);
  const offset = 11 + fields.length;
  view.setUint32(offset, Date.parse(date)/1000 - 631065600, littleEndian);
  view.setUint8(offset+4, 1);
  view.setUint32(offset+5, 1832500, littleEndian);
  if (withDistance) view.setUint32(offset+9, 512380, littleEndian);
  const file = new Uint8Array(14+data.length+2);
  const header = new DataView(file.buffer);
  file.set([14,32,0,0,0,0,0,0,46,70,73,84]);
  header.setUint32(4,data.length,true);
  header.setUint16(12,fitCrc(file.subarray(0,12)),true);
  file.set(data,14);
  header.setUint16(14+data.length,fitCrc(file.subarray(0,-2)),true);
  return file;
}

test("FIT com CRC, campos de desenvolvedor, duas ordens de bytes e distância opcional", async () => {
  const bytes = fitActivity(true,true);
  const exercise = await readWorkoutFile(new File([bytes],"CORRIDA.FIT"));
  assert.deepEqual(exercise, { format:"fit",startedAt,sport:"running",durationSeconds:1832.5,distanceMeters:5123.8 });
  const indoor = await readWorkoutFile(new File([fitActivity(false,false)],"esteira.fit"));
  assert.equal(indoor.distanceMeters,null);
  assert.equal(indoor.startedAt,startedAt);
  bytes[20] ^= 1;
  await assert.rejects(readWorkoutFile(new File([bytes],"corrompido.fit")),/arquivo FIT ou TCX válido/);
});

test("vincula uma atividade por treino e por atleta, preserva a prescrição e mantém a revisão", async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const root = new URL("../",import.meta.url);
  const migrations = readdirSync(new URL("migrations/",root)).filter(name => name.endsWith(".sql")).sort();
  for (const path of ["api/migrations/0001_create_users.sql",...migrations.map(name => "migrations/"+name)]) {
    db.exec(readFileSync(new URL(path,root),"utf8"));
  }
  for (const [id,role] of [["ana","atleta"],["bia","atleta"],["carlos","treinador(a)"],["elisa","treinador(a)"]]) {
    db.prepare("INSERT INTO users(id,name,email,email_normalized,role,password_salt,password_hash,terms_accepted_at) VALUES (?,?,?,?,?,'','','')").run(id,id,id+"@test.invalid",id+"@test.invalid",role);
    db.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES (?,?,'2099-01-01')").run(await sha256(id),id);
  }
  db.exec("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES ('carlos','ana','active'),('elisa','bia','active')");
  const ids = Array.from({length:6},() => crypto.randomUUID());
  const [workoutId,second,foreign,otherDate,cancelled,completed] = ids;
  for (const id of ids) {
    const differentAthlete = id === foreign;
    db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,status,duration_minutes,distance_km) VALUES (?,?,?,?,?,?,60,10)")
      .run(id,differentAthlete ? "elisa" : "carlos",differentAthlete ? "bia" : "ana",id===otherDate ? "2026-01-02" : "2026-01-01","Rodagem",id===completed ? "completed" : "released");
  }
  db.prepare("UPDATE workouts SET cancelled_at='2025-12-30' WHERE id=?").run(cancelled);

  const env = { DB: {
    prepare: sql => ({ bind: (...params) => ({
      first: async () => db.prepare(sql).get(...params),
      all: async () => ({ results:db.prepare(sql).all(...params) }),
      run: () => ({ meta:db.prepare(sql).run(...params) }),
    }) }),
    batch: async statements => {
      db.exec("BEGIN");
      try {
        const results = statements.map(statement => statement.run());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  } };
  const activity = { workoutId,format:"fit",startedAt,sport:"running",durationSeconds:1832.5,distanceMeters:5123.8 };
  const call = (fn,actor,{query="",body,method=body ? "POST" : "GET"}={}) => fn({
    env, request:new Request("https://vetra.test/"+query,{
      method, headers:{ cookie:"__Host-vetra_session="+actor,origin:"https://vetra.test","content-type":"application/json" },
      body:body && JSON.stringify(body),
    }),
  });
  const submit = (actor,changes={}) => call(importWorkout,actor,{body:{...activity,...changes}});
  assert.equal((await submit("carlos")).status,403);
  assert.equal((await submit("bia")).status,409);
  for (const id of [foreign,otherDate,cancelled,completed]) assert.equal((await submit("ana",{workoutId:id})).status,409);
  assert.equal((await submit("ana",{distanceMeters:-1})).status,400);
  assert.equal((await submit("ana",{startedAt:"2026-02-31T01:30:00.000Z"})).status,400);

  const [first,repeat] = await Promise.all([submit("ana"),submit("ana",{format:"tcx",startedAt:"2026-01-02T01:30:00.150Z"})]);
  const results = await Promise.all([first.json(),repeat.json()]);
  assert.deepEqual(results.map(result => result.replayed).sort(),[false,true]);
  assert.equal((await submit("ana",{workoutId:second,format:"tcx"})).status,409);
  assert.equal((await submit("bia",{workoutId:foreign,distanceMeters:null})).status,200);

  const event = db.prepare("SELECT duration_seconds,distance_meters FROM workout_file_imports WHERE workout_id=?").get(workoutId);
  assert.equal(event.duration_seconds,1832.5);
  assert.equal(event.distance_meters,5123.8);
  const {workout} = await (await call(workoutDetail,"carlos",{query:"?id="+workoutId})).json();
  assert.equal(workout.status,"completed");
  assert.equal(workout.execution_revision,1);
  assert.equal(workout.prescribed_duration,60);
  assert.equal(workout.prescribed_distance,10);
  assert.equal(workout.recorded_duration,31);
  assert.equal(workout.recorded_distance,5.1238);
  assert.match(workout.import_format,/^(fit|tcx)$/);
  assert.equal(Object.hasOwn(workout,"started_at"),false);
  assert.equal((await call(workoutDetail,"elisa",{query:"?id="+workoutId})).status,404);

  const pending = await (await call(workoutList,"ana",{query:"?view=matchable&source=file&date=2026-01-01"})).json();
  assert.deepEqual(pending.workouts.map(row => row.id),[second]);
  const activityId = crypto.randomUUID();
  db.prepare("INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at) VALUES (?,'ana','strava','1','Corrida','2026-01-01')").run(activityId);
  const attemptedLink = await call(stravaLink,"ana",{body:{provider:"strava",action:"link-activity",activityId,workoutId}});
  assert.equal(attemptedLink.status,404);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM notifications WHERE resource_id=?").get(workoutId).n,1);

  const correction = await call(correctWorkout,"ana",{method:"PATCH",body:{
    id:workoutId,action:"correct",outcome:"completed",revision:1,durationMinutes:31,distanceKm:5.12,comment:"Rodagem leve",
  }});
  assert.equal(correction.status,200);
  assert.equal((await submit("ana")).status,200);
  const notification = db.prepare("SELECT title FROM notifications WHERE resource_id=? AND recipient_user_id='carlos'").get(workoutId);
  assert.match(notification.title,/revisão 2/);
  const zeppEnv = {...env, APP_BASE_URL:"https://vetra.test",ZEPP_CLIENT_ID:"test",ZEPP_CLIENT_SECRET:"test",
    ZEPP_ACTIVITY_FIT_ENABLED:"true",ZEPP_WEBHOOK_KEY:"x".repeat(43),WEARABLES_ENCRYPTION_KEY:btoa("a".repeat(32))};
  const api = (route,url,actor,cookie="",body) => route({env:zeppEnv,request:new Request(url,{
    method:body ? "POST" : "GET",headers:{cookie:"__Host-vetra_session="+actor+"; "+cookie,origin:"https://vetra.test"},
    body:body && JSON.stringify(body),
  })});
  const origin = "https://vetra.test";
  const connect = await api(zeppGet,origin+"/?connect=1","ana");
  assert.equal(connect.status,303);
  const cookie = connect.headers.get("set-cookie").split(";")[0];
  const state = new URLSearchParams(connect.headers.get("location").split("?").at(-1)).get("state");
  const callback = origin+"/api/athlete/integrations/zepp/callback?code=example&state="+state;
  assert.match((await api(zeppCallback,callback,"bia",cookie)).headers.get("location"),/zepp=invalid/);
  const fit = fitActivity(true,true,"2026-01-02T01:31:00.000Z");
  let pulls = 0;
  const originalFetch = globalThis.fetch;
  t.after(() => {globalThis.fetch=originalFetch;});
  globalThis.fetch = async (url,options) => {
    if (url === "https://auth.zepp.com/v2/oauth2/access_token") {
      assert.equal(options.body.get("redirect_uri"),origin+"/api/athlete/integrations/zepp/callback");
      return Response.json({user_id:"external-ana",access_token:"example-access",refresh_token:"example-refresh",expires_in:3600});
    }
    assert.equal(options.headers.authorization,"Bearer example-access");
    if (url.endsWith("/users/-/profile")) return Response.json({});
    assert.equal(url,"https://api-open.zepp.com/api/activity/file?id=123&token=abc");
    pulls++;
    return new Response(fit);
  };
  assert.match((await api(zeppCallback,callback,"ana",cookie)).headers.get("location"),/zepp=connected/);
  assert.match((await api(zeppCallback,callback,"ana",cookie)).headers.get("location"),/zepp=invalid/);
  const tasks = [];
  const web = (key,event) => zeppWebhook({env:zeppEnv,params:{key},waitUntil:task => tasks.push(task),
    request:new Request(origin+"/api/webhooks/zepp/"+key,{method:"POST",body:JSON.stringify([JSON.stringify(event)])}),
  });
  const ping = {activityFiles:[{userId:"external-ana",fileType:"FIT",summaryId:"123-file",
    callbackURL:"https://api-open.zepp.com/api/activity/file?id=123&token=abc"}]};
  assert.equal(zeppPullUrl("https://api-open.zepp.com.example.com/api/activity/file?id=1&token=x"),null);
  assert.equal((await web("bad",ping)).status,404);
  assert.equal((await web(zeppEnv.ZEPP_WEBHOOK_KEY,ping)).status,204);
  assert.equal((await web(zeppEnv.ZEPP_WEBHOOK_KEY,ping)).status,204);
  await Promise.all(tasks);
  assert.equal(pulls,1);
  const stored=db.prepare("SELECT summary,payload FROM zepp_fit_data WHERE part=0").get();
  assert.equal(JSON.parse(stored.summary).session.totalDistance,5123.8);
  const blocks=JSON.parse((await import("node:zlib")).gunzipSync(stored.payload).toString());
  assert.equal(blocks[0].group,"session");
  await web(zeppEnv.ZEPP_WEBHOOK_KEY,ping);
  await Promise.all(tasks);
  assert.equal(pulls,1);
  db.exec("DELETE FROM zepp_fit_data");
  await web(zeppEnv.ZEPP_WEBHOOK_KEY,ping);
  await Promise.all(tasks);
  assert.equal(pulls,2);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM zepp_fit_data").get().n,1);
  const zepp = await (await api(zeppGet,origin+"/","ana")).json();
  assert.equal(zepp.activities.length,0); // Fora da janela, preservada no histórico
  const {id:zeppActivityId} = db.prepare("SELECT id FROM zepp_activities WHERE summary_id='123-file'").get();
  assert.equal((await api(importWorkout,origin+"/","bia","",{zeppActivityId,workoutId:foreign})).status,404);
  assert.equal((await api(importWorkout,origin+"/","ana","",{zeppActivityId,workoutId:second,distanceMeters:1})).status,200);
  const linked = db.prepare("SELECT source,distance_meters FROM workout_file_imports WHERE workout_id=?").get(second);
  assert.equal(linked.source,"zepp");
  assert.equal(linked.distance_meters,5123.8);
  assert.equal(db.prepare("SELECT workout_id,pull_enc FROM zepp_activities WHERE id=?").get(zeppActivityId).workout_id,second);
  assert.equal(db.prepare("SELECT pull_enc FROM zepp_activities WHERE id=?").get(zeppActivityId).pull_enc,null);
  const revoke = {userId:"external-ana",eventType:"authorizationChange",changeType:"delete",eventTime:Date.now()};
  assert.equal((await web(zeppEnv.ZEPP_WEBHOOK_KEY,revoke)).status,204);
  assert.deepEqual(await (await api(zeppGet,origin+"/","ana")).json(),{configured:true,connected:false,activities:[]});
  assert.equal(db.prepare("SELECT source FROM workout_file_imports WHERE workout_id=?").get(second).source,"zepp");
});

test("FIT Zepp preserva zeros, escalas, tempo comprimido e exclui localização",async()=>{
  const {fitCollector}=await import("../functions/_lib/zepp-fit.js");
  const fit=fitCollector();
  const def={message:20,little:true,fields:[[253,4,134],[3,1,2],[4,1,2],[2,2,132],[0,4,133]].map(([number,size,type])=>({number,size,type}))};
  fit.message(new DataView(Uint8Array.from([31,0,0,0,146,0,196,9,5,6,7,8]).buffer),0,def,0);
  fit.message(new DataView(Uint8Array.from([255,88,201,9,5,6,7,8]).buffer),0,def,128);
  const result=await fit.finish();
  const data=JSON.parse((await import("node:zlib")).gunzipSync(new Uint8Array(result.chunks[0])).toString());
  assert.deepEqual(data[0].rows[0],[31,146,0,0]);
  assert.deepEqual(data[1].rows[0],[null,88,1,32]);
  assert.deepEqual(JSON.parse(result.summary).coverage.record,{timestamp:2,heartRate:1,cadence:2,altitude:2});
});
