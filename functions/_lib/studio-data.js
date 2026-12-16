const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})}
const denied=()=>fail("Acesso restrito à carteira ativa do treinador.",403)
const conflict=()=>fail("O registro mudou. Recarregue o Studio antes de salvar.",409)
function array(raw){
  try{const value=JSON.parse(raw); if(Array.isArray(value))return value}catch{}
  return []
}
function ids(items){
  if(!Array.isArray(items)||items.some(x=>typeof x!=="string"||!x.length||x.length>128))fail("Seleção inválida.")
  return [...new Set(items)]
}
const tables={group:"studio_groups",template:"studio_templates",draft:"studio_drafts"}
const scopeSql="SELECT assessment_id AS assessmentId,trainer_id AS trainerId,member_role AS memberRole FROM assessment_trainers WHERE trainer_id=? AND status='active'"
async function getScope(db,user){
  if(user.role!=="treinador(a)")denied()
  return await db.prepare(scopeSql).bind(user.user_id).first() || denied()
}
const portfolio=`SELECT u.id,u.name,ap.weekly_availability,ap.training_goal AS goal,
 a.id AS assessmentId,a.test_date AS testDate,a.zones_json,a.zone_method AS method,
 a.distance_meters AS distanceMeters,a.elapsed_seconds AS elapsedSeconds,a.average_pace_seconds_per_km AS pace,
 EXISTS(SELECT 1 FROM garmin_connections WHERE user_id=u.id AND expired=0) garmin,
 EXISTS(SELECT 1 FROM polar_connections WHERE user_id=u.id AND expired=0) polar,
 EXISTS(SELECT 1 FROM zepp_connections WHERE user_id=u.id) zepp,
 EXISTS(SELECT 1 FROM wearable_connections WHERE user_id=u.id AND provider='strava') strava,
 EXISTS(SELECT 1 FROM wearable_links WHERE athlete=u.id AND consent_at IS NOT NULL AND provider='apple') apple
 FROM trainer_athletes ta JOIN users u ON ta.athlete_id=u.id AND u.role='atleta'
 LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
 LEFT JOIN running_assessments a ON a.id=(SELECT r.id FROM running_assessments r
 WHERE r.trainer_id=ta.trainer_id AND r.athlete_id=u.id ORDER BY r.test_date DESC,r.created_at DESC,r.id DESC LIMIT 1)
 WHERE ta.trainer_id=? AND ta.status='active' ORDER BY u.name COLLATE NOCASE,u.id`
function parse(row){
  const data=JSON.parse(row.data_json)
  return {...data,id:row.id,trainerId:row.trainer_id,version:row.version}
}
export async function loadStudio(env,user){
  const db=env.DB, scope=await getScope(db,user)
  const {assessmentId,trainerId}=scope
  const owned=table=>db.prepare("SELECT * FROM "+table+" WHERE assessment_id=? AND trainer_id=? ORDER BY rowid").bind(assessmentId,trainerId)
  const result=await db.batch([
    db.prepare(scopeSql).bind(trainerId),
    db.prepare("SELECT u.id,u.name FROM assessment_trainers at JOIN users u ON u.id=at.trainer_id WHERE at.assessment_id=? AND at.status='active' ORDER BY u.name").bind(assessmentId),
    db.prepare(portfolio).bind(trainerId),
    db.prepare(`SELECT g.* FROM studio_groups g JOIN assessment_trainers a ON a.assessment_id=g.assessment_id AND a.trainer_id=g.trainer_id AND a.status='active'
      WHERE g.assessment_id=? AND (g.trainer_id=? OR EXISTS(SELECT 1 FROM json_each(g.data_json,'$.assistants') WHERE value=?)) ORDER BY g.rowid`).bind(assessmentId,trainerId,trainerId),
    db.prepare(`SELECT m.group_id AS groupId,m.athlete_id AS athleteId,m.is_primary AS main,m.joined_at AS joinedAt,m.left_at AS leftAt
      FROM studio_groups g JOIN studio_memberships m ON m.group_id=g.id
      JOIN trainer_athletes ta ON ta.trainer_id=? AND ta.athlete_id=m.athlete_id AND ta.status='active'
      WHERE g.assessment_id=? AND (g.trainer_id=? OR EXISTS(SELECT 1 FROM json_each(g.data_json,'$.assistants') WHERE value=?))
      ORDER BY m.joined_at`).bind(trainerId,assessmentId,trainerId,trainerId),
    owned(tables.template),owned(tables.draft)
  ])
  const [auth,trainers,rows,groupRows,links,models,draftRows]=result.map(x=>x.results||[])
  if(auth[0]?.assessmentId!==assessmentId)denied()
  const athletes=rows.map(({weekly_availability,zones_json,garmin,polar,zepp,strava,apple,...x})=>({
    ...x, availability:array(weekly_availability).map(String), zones:array(zones_json), zonesReviewed:/faixas revisadas/i.test(x.method||''),
    devices:Object.entries({garmin,polar,zepp,strava,apple}).filter(([,v])=>v).map(([k])=>k)
  }))
  const groups=groupRows.map(row=>({...parse(row),readOnly:row.trainer_id!==trainerId,athleteIds:[],primaryIds:[]}))
  const byId=new Map(groups.map(g=>[g.id,g]))
  const memberships=links.filter(x=>byId.has(x.groupId)).map(({main,...x})=>{
    if(!x.leftAt){
      const group=byId.get(x.groupId)
      group.athleteIds.push(x.athleteId)
      if(main)group.primaryIds.push(x.athleteId)
    }
    return {...x,primary:!!main}
  })
  const active=new Set(athletes.map(x=>x.id))
  const drafts=draftRows.map(parse).filter(d=>(!d.athleteId||active.has(d.athleteId))&&(!d.athleteIds||d.athleteIds.every(id=>active.has(id))))
  return {...scope,userName:user.name,trainers,athletes,groups,memberships,templates:models.map(parse),drafts}
}

async function snapshot(db,model,assessment,trainer){
  if(!['cycle','week','workout','test'].includes(model.type))fail("Escolha o tipo do modelo.")
  if(!['cycle','week'].includes(model.type)){model.items=[];return}
  if(!Array.isArray(model.items)||!model.items.length||model.items.length>366)fail("Inclua a estrutura da metodologia.")
  const versions=await db.prepare(`SELECT v.* FROM studio_template_versions v JOIN studio_templates t ON t.id=v.template_id
    JOIN (SELECT DISTINCT json_extract(value,'$.templateId') id,json_extract(value,'$.version') ver FROM json_each(?)) x
    ON t.id=x.id AND v.version=coalesce(x.ver,t.version)
    WHERE t.assessment_id=? AND t.trainer_id=?`).bind(JSON.stringify(model.items.map(x=>({templateId:x.templateId,version:x.version}))),assessment,trainer).all()
  model.items=model.items.map(x=>{
    const row=versions.results.find(y=>y.template_id===x.templateId&&(x.version==null||y.version===Number(x.version)))
    if(!row)fail("Confira o modelo e a versão escolhida.")
    const template={...JSON.parse(row.data_json),id:row.template_id,version:row.version}
    if(model.type==='week'?!['workout','test'].includes(template.type):template.type!=='week')fail("Estrutura de modelo incompatível.")
    const day=Number(x.day??1),week=Number(x.week??1)
    if(!Number.isInteger(day)||day<1||day>7||!Number.isInteger(week)||week<1||week>104)fail("Dia ou semana inválidos.")
    return {day,week,phase:String(x.phase||"").slice(0,80),template,templateId:template.id,version:template.version}
  })
}

export async function saveStudio(env,user,data){
  const db=env.DB, {assessmentId:team,trainerId:coach}=await getScope(db,user)
  const {action,item}=data||{}
  if(!Object.hasOwn(tables,action)||!item||Array.isArray(item)||typeof item!=="object")fail("Operação inválida.")
  const table=tables[action], id=item.id||crypto.randomUUID(), version=Number(item.version||0)+1
  if(typeof id!=="string"||id.length>128||!Number.isSafeInteger(version)||version<1)fail("Identificação inválida.")
  if(item.trainerId&&item.trainerId!==coach)denied()
  const name=String(item.name||"").trim()
  if(action!=="draft"&&(!name||name.length>120))fail("Informe um nome com até 120 caracteres.")
  const payload={...item,name}
  for(const key of ["id","version","readOnly","assessmentId","trainerId","transferFrom"])delete payload[key]
  const members=ids(item.athleteIds??[]),primary=ids(item.primaryIds??[]),transfers=item.transferFrom||{}
  const assistants=ids(item.assistants??[]),now=new Date().toISOString()
  if(action==="group"){
    for(const key of ["primaryIds","athleteIds","athleteId"])delete payload[key]
    payload.assistants=assistants
    if(primary.some(x=>!members.includes(x))||Object.keys(transfers).some(x=>!members.includes(x)||transfers[x]===id))fail("Revise os integrantes selecionados.")
  }
  if(action==="template")await snapshot(db,payload,team,coach)
  const json=JSON.stringify(payload)
  if(new TextEncoder().encode(json).length>850000)fail("A estrutura excede o limite. Divida o ciclo em etapas.")
  const statements=[]
  const add=(sql,...args)=>statements.push(db.prepare(sql).bind(...args))
  // Primeira operação do lote assegura escopo em tempo de gravação. CHECK reverte todo o lote D1 em falha.
  const check=(expr,...params)=>add(`INSERT INTO studio_audit(id,assessment_id,trainer_id,action,entity_id,version,valid)
    VALUES(?,?,?,?,?,?,CASE WHEN ${expr} THEN 1 ELSE 0 END)`,crypto.randomUUID(),team,coach,action,id,version,...params)
  check(`EXISTS(SELECT 1 FROM assessment_trainers WHERE assessment_id=? AND trainer_id=? AND status='active')
    AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM trainer_athletes l
      JOIN users u ON u.id=l.athlete_id AND u.role='atleta' WHERE l.athlete_id=x.value AND l.trainer_id=? AND l.status='active'))
    AND NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM assessment_trainers a
      WHERE a.assessment_id=? AND a.trainer_id=x.value AND a.status='active'))`,team,coach,
    JSON.stringify(item.athleteId?[...members,item.athleteId]:members),coach,JSON.stringify(assistants),team)
  if(version===1)add("INSERT INTO "+table+"(id,assessment_id,trainer_id,version,data_json) VALUES(?,?,?,?,?)",id,team,coach,version,json)
  else {
    add("UPDATE "+table+" SET version=version+1,data_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND assessment_id=? AND trainer_id=? AND version=?",json,id,team,coach,version-1)
    // Falha de concorrência também precisa abortar o lote, sem deixar vínculos órfãos.
    add("INSERT INTO studio_audit(id) SELECT NULL WHERE changes()<>1")
  }
  if(action==="template")add("INSERT INTO studio_template_versions(template_id,version,data_json) VALUES(?,?,?)",id,version,json)
  if(action==="group"){
    const list=JSON.stringify(members),main=JSON.stringify(primary),move=JSON.stringify(transfers)
    if(Object.keys(transfers).length){
      check(`NOT EXISTS(SELECT 1 FROM json_each(?) x WHERE NOT EXISTS(SELECT 1 FROM studio_memberships m JOIN studio_groups g ON g.id=m.group_id
        WHERE g.assessment_id=? AND g.trainer_id=? AND m.group_id=x.value AND m.athlete_id=x.key AND m.left_at IS NULL))`,move,team,coach)
      add(`UPDATE studio_memberships SET left_at=? WHERE left_at IS NULL AND EXISTS(SELECT 1 FROM json_each(?) x WHERE x.key=athlete_id AND x.value=group_id)`,now,move)
    }
    add(`UPDATE studio_groups SET version=version+1,updated_at=CURRENT_TIMESTAMP WHERE assessment_id=? AND trainer_id=? AND id<>?
      AND (id IN(SELECT value FROM json_each(?)) OR id IN(SELECT group_id FROM studio_memberships WHERE left_at IS NULL AND is_primary=1 AND athlete_id IN(SELECT value FROM json_each(?))))`,team,coach,id,move,main)
    add(`UPDATE studio_memberships SET is_primary=0 WHERE left_at IS NULL AND is_primary=1 AND athlete_id IN(SELECT value FROM json_each(?))
      AND group_id IN(SELECT id FROM studio_groups WHERE trainer_id=? AND assessment_id=? AND id<>?)`,main,coach,team,id)
    add("UPDATE studio_memberships SET left_at=? WHERE group_id=? AND left_at IS NULL AND athlete_id NOT IN(SELECT value FROM json_each(?))",now,id,list)
    add(`INSERT INTO studio_memberships(id,group_id,athlete_id,is_primary,joined_at)
      SELECT lower(hex(randomblob(16))),?,value,value IN(SELECT value FROM json_each(?)),? FROM json_each(?) WHERE true
      ON CONFLICT(group_id,athlete_id) WHERE left_at IS NULL DO UPDATE SET is_primary=excluded.is_primary`,id,main,now,list)
  }
  try {await db.batch(statements)}
  catch(error){
    if(/CHECK constraint failed: valid/i.test(error.message))denied()
    if(/studio_audit.id|UNIQUE constraint/i.test(error.message))conflict()
    throw error
  }
  return {id,version}
}
