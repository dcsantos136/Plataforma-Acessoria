import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {sha256} from "../functions/_lib/auth.js";
import {onRequestGet as list,onRequestPost as post} from "../functions/api/athlete/integrations/garmin.js";
import {onRequestGet as callback} from "../functions/api/athlete/integrations/garmin/callback.js";
import {onRequestPost as receive} from "../functions/api/webhooks/garmin/[key].js";
import {onRequestPatch as sendWorkout} from "../functions/api/trainer/workouts.js";
import {onRequestPatch as completeWorkout} from "../functions/api/athlete/workouts.js";
import {onRequestGet as listPolar,onRequestPost as postPolar} from "../functions/api/athlete/integrations/polar.js";
import {onRequestGet as callbackPolar} from "../functions/api/athlete/integrations/polar/callback.js";
import {onRequestGet as strava} from "../functions/api/athlete/integrations.js";
import {onRequestGet as zepp} from "../functions/api/athlete/integrations/zepp.js";

test("Galeria: conta, origem, permissões, ordem, deduplicação e revogação",async t=>{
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

  const origin="https://vetra.test", key="k".repeat(40);
  Object.assign(env,{APP_BASE_URL:origin,GARMIN_CLIENT_ID:"client",GARMIN_CLIENT_SECRET:"secret",GARMIN_WEBHOOK_KEY:key,
    ZEPP_CLIENT_ID:"client",ZEPP_CLIENT_SECRET:"secret",ZEPP_WEBHOOK_KEY:key,WEARABLES_ENCRYPTION_KEY:btoa("x".repeat(32))});
  const call=(route,actor="ana",path="/",cookie="",body)=>route({env,request:new Request(origin+path,{
    headers:{cookie:"__Host-vetra_session="+actor+"; "+cookie,origin,"content-type":"application/json"},
    method:body?"POST":"GET",body:JSON.stringify(body)})});
  assert.equal((await call(list,"carlos")).status,403);
  assert.equal((await call(list,"none")).status,401);
  let backfillCalls=0,permissionResponse, exportedWorkout, scheduledWorkout;
  let polarMember, polarExpired=false, polarTokenError, polarTokenRedirect, polarRegistrationStatus;
  Object.assign(env,{POLAR_CLIENT_ID:"polar-client",POLAR_CLIENT_SECRET:"polar-secret"});
  let allowed=false,tokenFailure=null;
  t.mock.method(globalThis,"fetch",async (url,options)=>{
    if (url.startsWith("https://polarremote.com/")) {
      assert.equal(options.redirect,"manual","Polar credentials must not follow redirects");
      assert.equal(options.headers.authorization,"Basic "+btoa("polar-client:polar-secret"));
      assert.equal(options.body.get("redirect_uri"),origin+"/api/athlete/integrations/polar/callback");
      if(polarTokenRedirect)return Response.redirect("https://redirect.invalid/token",307);
      if(polarTokenError)return Response.json({error:polarTokenError},{status:401});
      return Response.json({access_token:"polar-access",x_user_id:123,expires_in:3600});
    }
    if (url.startsWith("https://www.polaraccesslink.com/")) {
      assert.equal(options.headers.authorization,"Bearer polar-access");
      assert.equal(options.redirect,"manual","Polar credentials must not follow redirects");
      if (url.endsWith("/users") && options.method==="POST") {
        if(polarRegistrationStatus)return new Response(null,{status:polarRegistrationStatus});
        const member = JSON.parse(options.body)["member-id"];
        if(polarMember)return new Response(null,{status:409});
        polarMember=member;
        return Response.json({"polar-user-id":123,"member-id":member},{status:201});
      }
      if (url.endsWith("/users/123")) return options.method==="DELETE"?new Response(null,{status:204}):
        Response.json({"polar-user-id":123,"member-id":polarMember});
      if (url.endsWith("/exercises")) return polarExpired?new Response(null,{status:401}):
        Response.json([{id:"P1",sport:"RUNNING",start_time:"2026-11-01T21:15:00",start_time_utc_offset:-180,duration:"PT31M30.5S",distance:5500}]);
    }
    assert.equal(options.redirect,"manual","Garmin credentials must not follow redirects");
    if(url.endsWith("/workoutportal/workout/v2")){
      assert.equal(options.method,"POST");
      assert.equal(exportedWorkout,undefined,"duplicate sends must not recreate the Garmin workout");
      exportedWorkout=JSON.parse(options.body);
      return Response.json({workoutId:314});
    }
    if(url.endsWith("/training-api/schedule/")){
      scheduledWorkout=JSON.parse(options.body);
      return Response.json({scheduleId:271});
    }
    if(url.includes("oauth/token"))assert.ok(url.startsWith("https://diauth.garmin.com/"),"OAuth code and refresh exchanges must use Garmin's current auth host");
    if(url.endsWith("/permissions")&&permissionResponse)return permissionResponse.clone();
    if(url.includes("/backfill/activities?")){
      backfillCalls++;
      const q=new URL(url).searchParams;
      assert.equal(q.get("summaryEndTimeInSeconds")-q.get("summaryStartTimeInSeconds"),7*86400);
      return new Response(null,{status:202});
    }
    if(url.includes("oauth/token")&&tokenFailure)return Response.json({error:tokenFailure},{status:401});
    return Response.json(url.includes("oauth/token")?
      {access_token:"secret-access",refresh_token:"secret-refresh",expires_in:3600}:
      url.endsWith("permissions")?(allowed?[["ACTIVITY_EXPORT"]]:[["HEALTH_EXPORT"]]):{userId:"account"});
  });
  async function connect(){
    const r=await call(list,"ana","/?connect=1");
    const cookie=r.headers.get("set-cookie").split(";")[0];
    const url="/?code=ok";
    return call(callback,"none",url,cookie);
  }
  assert.equal((await call(listPolar,"carlos")).status,403);
  async function connectPolar(actor="ana", invalid=false) {
    const start=await call(listPolar,actor,"/?connect=1");
    const auth=new URL(start.headers.get("location"));
    assert.equal(auth.origin,"https://flow.polar.com");
    assert.equal(auth.searchParams.get("scope"),"accesslink.read_all");
    const cookie=start.headers.get("set-cookie").split(";")[0];
    return call(callbackPolar,actor,"/?code=ok&state="+(invalid?"wrong":auth.searchParams.get("state")),cookie);
  }
  assert.match((await connectPolar("ana",true)).headers.get("location"),/polar=invalid/);
  polarTokenError="invalid_client";
  assert.match((await connectPolar()).headers.get("location"),/polar=failed-token-invalid_client/);
  polarTokenError="untrusted detail https://example.com/";
  assert.match((await connectPolar()).headers.get("location"),/polar=failed-token-http-401/);
  polarTokenError=null;
  polarTokenRedirect=true;
  assert.match((await connectPolar()).headers.get("location"),/polar=failed-token-http-307/);
  polarTokenRedirect=false;
  polarRegistrationStatus=403;
  assert.match((await connectPolar()).headers.get("location"),/polar=failed-registration-http-403/);
  polarRegistrationStatus=null;
  assert.match((await connectPolar()).headers.get("location"),/polar=connected/);
  assert.match((await connectPolar()).headers.get("location"),/polar=connected/);
  assert.match((await connectPolar("bia")).headers.get("location"),/polar=different/);
  for(let i=0;i<2;i++) assert.equal((await call(postPolar,"ana","/","",{action:"sync"})).status,200);
  const polar=await (await call(listPolar)).json();
  assert.deepEqual(polar.activities,[{provider:"polar",id:"P1",title:"RUNNING",started_at:"2026-11-02T00:15:00.000Z",duration_seconds:1890.5,distance_meters:5500}]);
  assert.deepEqual((await (await call(listPolar,"bia")).json()).activities,[]);
  assert.doesNotMatch(JSON.stringify(polar),/polar-access|access_enc/);
  polarExpired=true;
  assert.equal((await call(postPolar,"ana","/","",{action:"sync"})).status,409);
  assert.equal((await (await call(listPolar)).json()).expired,true);
  assert.equal((await call(postPolar,"ana","/","",{action:"disconnect"})).status,200);
  assert.equal(db.prepare("SELECT count(*) n FROM polar_activities").get().n,0);
  const staleStart=await call(list,"ana","/?connect=1");
  const staleCookie=staleStart.headers.get("set-cookie").split(";")[0];
  const stale=await call(callback,"none","/?state=not-the-request-state&code=ok",staleCookie);
  assert.match(stale.headers.get("location"),/invalid-state-expired/);
  assert.match((await connect()).headers.get("location"),/failed-permission-missing/);
  for(const [response,code] of [[new Response(null,{status:403}),"http-403"],[Response.json({unknown:true}),"format"]]){
    permissionResponse=response;
    assert.ok((await connect()).headers.get("location").includes("failed-permission-"+code));
  }
  permissionResponse=Response.json({permissions:["ACTIVITY_EXPORT"]});
  assert.match((await connect()).headers.get("location"),/garmin=connected/);
  permissionResponse=null;
  tokenFailure="invalid_client";
  assert.match((await connect()).headers.get("location"),/failed-token-invalid_client/);
  tokenFailure=null;
  allowed=true;
  const connected=await connect();
  assert.match(connected.headers.get("location"),/connected/);
  assert.match(connected.headers.get("set-cookie"),/__Host-vetra_session=/);
  assert.equal(db.prepare("SELECT user_id FROM garmin_connections WHERE account='account'").get().user_id,"ana");
  for(let i=0;i<2;i++)assert.equal((await (await call(post,"ana","/","",{action:"sync"})).json()).pending,true);
  assert.equal(backfillCalls,0,"Starter access is push-only; sync must not request historical data");
  const send=k=>receive({env,params:{key:k},request:new Request(origin,{method:"POST",body:JSON.stringify({
    activities:[3,1,7,5,2,4,6].map(i=>({userId:"account",summaryId:String(i),activityName:"g"+i,startTimeInSeconds:1700000000+i}))
  })})});
  assert.equal((await send("bad")).status,404);
  for(let i=0;i<2;i++)assert.equal((await send(key)).status,200);
  assert.equal(db.prepare("SELECT count(*) n FROM garmin_activities").get().n,7);
  db.exec("INSERT INTO wearable_connections(user_id,provider,provider_account_id,access_token_enc,refresh_token_enc,token_expires_at) VALUES('ana','strava','s','x','y',1)");
  db.exec("INSERT INTO zepp_connections VALUES('z','ana','zz','x','y',1,1,0,NULL)");
  for(const i of [3,1,7,5,2,4,6]){
    const date="2026-01-0"+i;
    db.prepare("INSERT INTO device_activities(id,user_id,provider,provider_activity_id,title,started_at) VALUES(?,'ana','strava',?,?,?)").run("s"+i,"s"+i,"s"+i,date);
    db.prepare("INSERT INTO zepp_activities(id,connection_id,summary_id,received_at,sport,started_at) VALUES(?,'z',?,1,?,?)").run("z"+i,"z"+i,"z"+i,new Date(Date.now()-(7-i)*86400000-1000).toISOString());
  }
  db.exec("INSERT INTO zepp_activities(id,connection_id,summary_id,received_at,sport,started_at) VALUES('old','z','old',1,'old','2000-01-01T00:00:00.000Z')");
  for(const [fn,provider] of [[list,"garmin"],[strava,"strava"],[zepp,"zepp"]]){
    const data=await (await call(fn)).json();
    assert.deepEqual(data.activities.map(a=>a.title||a.sport),(provider==="zepp"?[7,6,5,4,3,2,1]:[7,6,5,4,3]).map(i=>provider[0]+i));
    assert.ok(data.activities.every(a=>a.provider===provider));
    assert.doesNotMatch(JSON.stringify(data),/secret-access|secret-refresh|access_enc/);
    assert.deepEqual((await (await call(fn,"bia")).json()).activities,[]);
  }
  const manual=await receive({env,params:{key},request:new Request(origin,{method:"POST",body:JSON.stringify({manuallyUpdatedActivities:[{
    userId:"account",summaryId:"manual-1",activityType:"RUNNING",startTimeInSeconds:1700000010,distanceInMeters:5000,durationInSeconds:1800,manual:true
  }]})})});
  assert.equal(manual.status,200);
  assert.equal(db.prepare("SELECT title FROM garmin_activities WHERE id='manual-1'").get().title,"RUNNING");
  assert.equal(db.prepare("SELECT count(*) n FROM garmin_activities").get().n,8);
  const firstWorkout=crypto.randomUUID(), secondWorkout=crypto.randomUUID();
  for(const workout of [firstWorkout,secondWorkout]){
    db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,status) VALUES (?,'carlos','ana','2023-11-14','Corrida','released')").run(workout);
  }
  // UTC midnight still belongs to the previous workout day in São Paulo.
  db.prepare("UPDATE garmin_activities SET started_at=? WHERE id='manual-1'").run("2023-11-15T01:00:00.000Z");
  const choices=async (workout,actor="ana")=>(await (await call(list,actor,"/?workoutId="+workout)).json()).activities;
  assert.ok((await choices(firstWorkout)).some(activity=>activity.id==="manual-1"));
  assert.deepEqual(await choices(firstWorkout,"bia"),[]);
  const submissionId=crypto.randomUUID();
  const complete=async id=>completeWorkout({env,request:new Request(origin,{method:"PATCH",
    headers:{cookie:"__Host-vetra_session=ana",origin,"content-type":"application/json"},
    body:JSON.stringify({id,submissionId,action:"complete",garminActivityId:"manual-1",durationMinutes:1,distanceKm:1})})});
  assert.equal((await complete(firstWorkout)).status,200);
  assert.equal((await (await complete(firstWorkout)).json()).replayed,true);
  assert.equal((await complete(secondWorkout)).status,409);
  assert.ok(!(await choices(secondWorkout)).some(activity=>activity.id==="manual-1"));
  const record=db.prepare("SELECT execution_outcome,recorded_duration_minutes,recorded_distance_km FROM workouts WHERE id=?").get(firstWorkout);
  assert.deepEqual(Object.values(record),["completed",30,5]);
  const plannedId=crypto.randomUUID();
  db.exec("INSERT INTO trainer_athletes(trainer_id,athlete_id,status) VALUES ('carlos','ana','active')");
  db.prepare("INSERT INTO workouts(id,trainer_id,athlete_id,workout_date,title,modality,status,distance_km) VALUES (?,'carlos','ana','2023-11-14','Corrida prescrita','Corrida','released',6)").run(plannedId);
  const exportWorkout=actor=>sendWorkout({env,request:new Request(origin,{method:"PATCH",
    headers:{cookie:"__Host-vetra_session="+actor,origin,"content-type":"application/json"},
    body:JSON.stringify({id:plannedId,action:"send-garmin"})})});
  assert.equal((await exportWorkout("elisa")).status,409);
  assert.equal((await exportWorkout("carlos")).status,200);
  assert.equal((await exportWorkout("carlos")).status,200);
  assert.match(exportedWorkout.workoutName,/^\[VT-[0-9a-f]{12}\] Corrida prescrita$/);
  assert.deepEqual(scheduledWorkout,{workoutId:314,date:"2023-11-14"});
  assert.equal(exportedWorkout.segments[0].steps[0].durationValue,6000);
  const pushExecution=(summaryId,properties,kind="activities")=>receive({env,params:{key},request:new Request(origin,{method:"POST",body:JSON.stringify({[kind]:[{
    userId:"account",summaryId,activityName:exportedWorkout.workoutName,startTimeInSeconds:1700000030,distanceInMeters:6100,durationInSeconds:1920,manual:false,...properties
  }]})})});
  for(const [summaryId,properties,kind] of [
    ["manual-export",{manual:true},"manuallyUpdatedActivities"],
    ["unrelated",{activityName:"Corrida"}],
    ["other-account",{userId:"other"}],
  ]) assert.equal((await pushExecution(summaryId,properties,kind)).status,200);
  assert.equal(db.prepare("SELECT status FROM workouts WHERE id=?").get(plannedId).status,"released");
  for(let i=0;i<2;i++)assert.equal((await pushExecution("watch-export",{})).status,200);
  assert.deepEqual(Object.values(db.prepare("SELECT status,recorded_duration_minutes,recorded_distance_km,execution_revision FROM workouts WHERE id=?").get(plannedId)),["completed",32,6.1,1]);
  assert.equal(db.prepare("SELECT activity_id FROM garmin_workout_links WHERE workout_id=?").get(plannedId).activity_id,"watch-export");
  allowed=false;
  assert.equal((await call(post,"ana","/","",{action:"sync"})).status,409);
  assert.equal((await (await call(list)).json()).expired,true);
  assert.equal((await call(post,"ana","/","",{action:"disconnect"})).status,200);
  assert.equal((await (await call(list)).json()).connected,false);
});
