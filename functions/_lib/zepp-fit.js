import {fields,groups} from "./fit-fields.js";

// Base type, width and missing sentinel per FIT protocol. Never coerce missing to zero.
const types = [
  ["Uint8",1,255],["Int8",1,127],["Uint8",1,255],["Int16",2,32767],
  ["Uint16",2,65535],["Int32",4,2147483647],["Uint32",4,4294967295],null,
  ["Float32",4],["Float64",8],["Uint8",1,0],["Uint16",2,0],["Uint32",4,0],["Uint8",1,255]
];
function decode(view,cursor,field,little,meta) {
  const type=types[field.type&31];
  if (!type || !field.size || field.size%type[1]) return null;
  const [method,width,missing]=type;
  const values=[];
  for(let i=0;i<field.size;i+=width){
    const n=view["get"+method](cursor+i,little);
    values.push(n===missing||!Number.isFinite(n)?null:n/meta[1]-meta[2]);
  }
  return values.length===1?values[0]:values.some(v=>v!==null)?values:null;
}

// Column order is saved per definition, so absent fields and irregular samples stay aligned.
export function fitCollector(){
  let timestamp,block,previous,bytes=0,truncated=false;
  const counts={},coverage={},session={},parts=[];
  return {
    message(view,cursor,definition,header){
      const id=definition.message, group=groups[id], compressed=header&128;
      const row=[],names=[];
      if(compressed && timestamp!=null) timestamp+=((header&31)-(timestamp&31)+32)%32;
      for(const field of definition.fields){
        const key=field.number;
        if(compressed && key===253)continue;
        const meta=fields[id]?.[key];
        if(key===253 && field.size===4){
          const t=view.getUint32(cursor,definition.little);
          if(t!==0xffffffff)timestamp=t;
        }
        if(meta){
          const value=decode(view,cursor,field,definition.little,meta);
          names.push(meta[0]);
          row.push(value);
        }
        cursor+=field.size;
      }
      if(!group)return;
      if(compressed){names.push("timestamp");row.push(timestamp??null);}
      if(!names.length)return;
      counts[group]=(counts[group]||0)+1;
      const stats=coverage[group]??={};
      for(let i=0;i<row.length;i++){
        if(row[i]==null)continue;
        const name=names[i];
        stats[name]=(stats[name]||0)+1;
        if(group==="session")session[name]=row[i];
      }
      if(truncated)return;
      if(previous!==definition || block.compressed!==!!compressed || block.rows.length>=1024){
        block={group,columns:names,compressed:!!compressed,rows:[]};
        previous=definition;
        parts.push(block);
        bytes+=JSON.stringify(names).length+80;
      }
      bytes+=JSON.stringify(row).length+1;
      if(bytes>12000000 || parts.length>20000){truncated=true;return;}
      block.rows.push(row);
    },
    async finish(){
      const stream=new Blob([JSON.stringify(parts)]).stream().pipeThrough(new CompressionStream("gzip"));
      const data=await new Response(stream).arrayBuffer();
      const chunks=[];
      for(let i=0;i<data.byteLength;i+=512000)chunks.push(data.slice(i,i+512000));
      return {summary:JSON.stringify({version:1,counts,coverage,session,truncated}),chunks};
    }
  };
}

// Additive and idempotent, including for deployments that don't run D1 migrations automatically.
export async function ensureFitSchema(db){
  await db.prepare(`CREATE TABLE IF NOT EXISTS zepp_fit_data (
    activity_id TEXT NOT NULL REFERENCES zepp_activities(id) ON DELETE CASCADE,
    part INTEGER NOT NULL, summary TEXT, payload BLOB NOT NULL,
    PRIMARY KEY(activity_id,part)
  )`).bind().run();
}
