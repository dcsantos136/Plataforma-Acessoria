import {sha256} from "./auth.js";
const limits={durationSeconds:86400,distanceMeters:500000,averageHeartRate:300,maxHeartRate:300,
  activeCalories:30000,cadenceSpm:400,ascentMeters:20000,averagePowerWatts:5000};
const labels=["externalId","sourceApp","device"];
const allowed=new Set([...Object.keys(limits),...labels,"startedAt","endedAt","type"]);
const invalid=()=>{throw new Error("Atividade inválida");};
function instant(value){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))invalid();
  if(new Date(value.slice(0,10)).toISOString().slice(0,10)!==value.slice(0,10))invalid();
  return new Date(value).toISOString();
}
export async function normalizeRun(raw,days=7,now=Date.now()){
  if(!raw||Object.keys(raw).some(k=>!allowed.has(k))||!["running","indoorRunning","outdoorRunning"].includes(raw.type))invalid();
  const startedAt=instant(raw.startedAt),endedAt=raw.endedAt==null?null:instant(raw.endedAt);
  const start=Date.parse(startedAt);
  if(start>now+300000||start<now-days*86400000-300000||
    (endedAt&&(endedAt<=startedAt||Date.parse(endedAt)>now+300000||Date.parse(endedAt)-start>86400000)))invalid();
  const data={type:raw.type,startedAt,endedAt};
  for(const name of labels){
    const v=raw[name];
    if(v!=null&&(typeof v!=="string"||v.length>128||/[\x00-\x1f]/.test(v)))invalid();
    data[name]=v?.trim()||null;
  }
  for(const [name,max] of Object.entries(limits)){
    const v=raw[name];
    if(v!=null&&(!Number.isFinite(v)||v<0||v>max))invalid();
    data[name]=v??null;
  }
  if(data.durationSeconds===0||data.maxHeartRate===0||data.averageHeartRate===0||
    (data.maxHeartRate!=null&&data.averageHeartRate>data.maxHeartRate))invalid();
  data.paceSecondsKm=data.durationSeconds&&data.distanceMeters?Math.round(data.durationSeconds*1000/data.distanceMeters):null;
  data.key=await sha256(data.externalId?"id:"+data.externalId:"run:"+startedAt);
  return data;
}
