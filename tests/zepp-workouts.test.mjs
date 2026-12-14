import assert from "node:assert/strict";
import test from "node:test";
import { pushZeppTrainingWeek } from "../functions/_lib/zepp.js";
import { sealToken } from "../functions/_lib/wearables.js";
import { panelToday, shiftPanelDate } from "../functions/_lib/panel.js";

const zones = [
  {name:"Z1",paceFastSecondsPerKm:554,paceSlowSecondsPerKm:702},
  {name:"Z2",paceFastSecondsPerKm:484,paceSlowSecondsPerKm:554},
  {name:"Z3",paceFastSecondsPerKm:421,paceSlowSecondsPerKm:453},
  {name:"Z4",paceFastSecondsPerKm:366,paceSlowSecondsPerKm:413},
];

function session(id,date,type,title,blocks,intensityText) {
  return {id,workout_date:date,session_type:type,title,duration_minutes:type==="continuous"?40:30,
    blocks_text:blocks,intensity_type:"text",intensity_text:intensityText,notes:"Faça em percurso seguro.",
    version:1,zones_json:JSON.stringify(zones)};
}

function testDb(rows) {
  return {prepare(sql) {
    assert.match(sql,/WITH ranked AS/);
    return {bind(athleteId,startDate,endDate) {
      assert.equal(athleteId,"athlete-1");
      assert.equal(startDate,panelToday());
      assert.equal(endDate,shiftPanelDate(startDate,6));
      return {all:async()=>({results:rows})};
    }};
  }};
}

test("envia a semana publicada à Workout V2 com alvos de ritmo e blocos", async () => {
  const today=panelToday(),tomorrow=shiftPanelDate(today,1),next=shiftPanelDate(today,2);
  const sessions=[
    session("easy-session",today,"easy","Rodagem leve de base","30 min contínuos em Z2","Conversa em frases completas."),
    session("quality-session",tomorrow,"quality","Treino intervalado",
      "Aquecimento: 10 min em Z1/Z2; bloco principal: 6 × (2 min em Z4 + 1 min em Z1); desaquecimento: 2 min em Z1.",
      "Tiros em Z4; aquecimento, recuperações e desaquecimento leves."),
    session("continuous-session",next,"continuous","Corrida contínua com limiar",
      "Parte inicial: 24 min em Z2; bloco de limiar: 8 min em Z3; desaquecimento: 8 min em Z1/Z2.",
      "Trecho leve em Z2 e bloco controlado em Z3."),
  ].map(item=>({...item,snapshot_json:JSON.stringify({sessions:[
    {date:today,type:"easy",intensityType:"zone",zone:"Z2",loadSplit:{unit:"min"}},
    {date:tomorrow,type:"quality",intensityType:"text",loadSplit:{unit:"min"}},
    {date:next,type:"continuous",intensityType:"text",loadSplit:{unit:"min"}},
  ]})}));
  const env={DB:testDb(sessions),WEARABLES_ENCRYPTION_KEY:btoa("k".repeat(32))};
  const connection={user_id:"athlete-1",expires_at:Math.floor(Date.now()/1000)+3600,access_enc:await sealToken(env,"test-access")};
  const originalFetch=globalThis.fetch;
  let sent;
  globalThis.fetch=async(url,options)=>{
    assert.equal(url,"https://api-open.zepp.com/users/-/workouts?version=2.0.0");
    assert.equal(options.headers.authorization,"Bearer test-access");
    sent=JSON.parse(options.body);
    return Response.json({code:1});
  };
  try {
    const result=await pushZeppTrainingWeek(env,connection,"athlete-1");
    assert.deepEqual(result,{startDate:today,endDate:shiftPanelDate(today,6),count:3});
    assert.equal(sent.startDate,today);
    assert.equal(sent.endDate,shiftPanelDate(today,6));
    assert.equal(sent.workouts.length,3);
    assert.equal(sent.workouts[0].steps[0].targetType,"PACE_LAP");
    assert.deepEqual([sent.workouts[0].steps[0].targetValueLow,sent.workouts[0].steps[0].targetValueHigh],[484,554]);
    assert.equal(sent.workouts[1].steps[1].type,"WorkoutRepeatStep");
    assert.equal(sent.workouts[1].steps[1].repeatValue,6);
    assert.equal(sent.workouts[1].steps[1].steps[0].durationValue,120);
    assert.equal(sent.workouts[1].steps[1].steps[1].durationValue,60);
    assert.deepEqual(sent.workouts[2].steps.map(step=>step.durationValue),[1440,480,480]);
    assert.equal(new Set(sent.workouts.map(workout=>workout.workoutId)).size,3);
  } finally { globalThis.fetch=originalFetch; }
});

test("não envia uma janela vazia para não limpar treinos do Zepp", async () => {
  const env={DB:testDb([])};
  const result=await pushZeppTrainingWeek(env,{user_id:"athlete-1"},"athlete-1");
  assert.deepEqual(result,{startDate:panelToday(),endDate:shiftPanelDate(panelToday(),6),count:0});
});

test("Workout Data não exige FIT e não permite envio para outra conta",async()=>{
  const {zeppConfigured,zeppFitEnabled,receiveZeppEvents}=await import("../functions/_lib/zepp.js");
  const env={ZEPP_CLIENT_ID:"client",ZEPP_CLIENT_SECRET:"secret",WEARABLES_ENCRYPTION_KEY:"test"};
  assert.equal(zeppConfigured(env),true);
  assert.equal(zeppFitEnabled(env),false);
  env.ZEPP_WEBHOOK_KEY="k".repeat(40);
  assert.equal(zeppFitEnabled(env),false);
  assert.deepEqual(await receiveZeppEvents(env,[{activityFiles:[{userId:"u",summaryId:"s",fileType:"FIT",callbackURL:"https://api-open.zepp.com/api/activity/file?id=1&token=a"}]}]),[]);
  await assert.rejects(pushZeppTrainingWeek(env,{user_id:"another"},"athlete-1"),/inválida/);
  env.ZEPP_ACTIVITY_FIT_ENABLED="true";
  assert.equal(zeppFitEnabled(env),true);
});

test("Zepp identifica falhas OAuth sem devolver conteúdo do provedor",async()=>{
  const {zeppToken}=await import("../functions/_lib/zepp.js");
  const original=globalThis.fetch;
  try {
    for(const [error,stage] of [["invalid_client","invalid-client"],["private-value","http-400"]]){
      globalThis.fetch=async()=>Response.json({error},{status:400});
      await assert.rejects(zeppToken({},{}),{stage});
    }
    globalThis.fetch=async()=>Response.json({userId:123,access_token:"a",refresh_token:"b",expires_in:3600});
    assert.equal((await zeppToken({},{})).accountId,"123");
  } finally {globalThis.fetch=original;}
});

test("Zepp usa redirect manual no Cloudflare e não segue redirecionamentos com credenciais",async()=>{
  const {zeppToken,zeppFetch}=await import("../functions/_lib/zepp.js");
  const original=globalThis.fetch;
  const calls=[];
  try {
    globalThis.fetch=async(_,options)=>{
      calls.push(options.redirect);
      return Response.redirect("https://example.invalid/",302);
    };
    await assert.rejects(zeppToken({},{}),{stage:"http-302"});
    await assert.rejects(zeppToken({},{},"refresh"),{stage:"http-302"});
    assert.equal((await zeppFetch("https://api-open.zepp.com/users/-/profile","access")).status,302);
    assert.deepEqual(calls,["manual","manual","manual"]);
  } finally {globalThis.fetch=original;}
});
