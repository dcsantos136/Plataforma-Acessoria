import { reply, requireUser, sameOrigin, parseJson, rateLimit, sha256 } from "../_lib/auth.js";
import { conversationRetentionExpiry, removeExpiredConversations } from "../_lib/conversations.js";

const idPattern = /^[0-9a-f-]{36}$/i;

async function activePair(env, trainerId, athleteId) {
  return env.DB.prepare(`SELECT ta.trainer_id,ta.athlete_id,t.name AS trainer_name,a.name AS athlete_name
    FROM trainer_athletes ta JOIN users t ON t.id=ta.trainer_id JOIN users a ON a.id=ta.athlete_id
    WHERE ta.trainer_id=? AND ta.athlete_id=? AND ta.status='active'`)
    .bind(trainerId,athleteId).first();
}

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  if (!["atleta","treinador(a)"].includes(user.role)) return reply({ error:"Acesso não autorizado." },403);
  const now = new Date().toISOString();
  await removeExpiredConversations(env,now);
  const ownId = user.user_id;
  const result = await env.DB.prepare(`SELECT c.id,c.context_type,c.context_label,c.context_version,c.context_snapshot_json,
      c.updated_at,c.created_at,other.id AS participant_id,other.name AS participant_name,
      last.body AS last_message,last.created_at AS last_message_at,last.sender_id AS last_sender_id,
      COALESCE((SELECT COUNT(*) FROM conversation_messages unread
        WHERE unread.conversation_id=c.id AND unread.sender_id<>? AND unread.seq>c.${user.role === "atleta" ? "athlete" : "trainer"}_last_read_seq),0) AS unread_count
    FROM conversations c
    JOIN trainer_athletes ta ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
    JOIN users other ON other.id=CASE WHEN c.athlete_id=? THEN c.trainer_id ELSE c.athlete_id END
    LEFT JOIN conversation_messages last ON last.seq=(SELECT MAX(m.seq) FROM conversation_messages m WHERE m.conversation_id=c.id)
    WHERE c.athlete_id=? OR c.trainer_id=?
    ORDER BY c.updated_at DESC,c.id`).bind(ownId,ownId,ownId,ownId).all();
  const contacts = user.role === "atleta"
    ? await env.DB.prepare(`SELECT t.id,t.name FROM trainer_athletes ta JOIN users t ON t.id=ta.trainer_id
       WHERE ta.athlete_id=? AND ta.status='active' ORDER BY ta.is_primary DESC,t.name COLLATE NOCASE,t.id`).bind(ownId).all()
    : await env.DB.prepare(`SELECT a.id,a.name FROM trainer_athletes ta JOIN users a ON a.id=ta.athlete_id
       WHERE ta.trainer_id=? AND ta.status='active' ORDER BY a.name COLLATE NOCASE,a.id`).bind(ownId).all();
  const conversations = result.results || [];
  return reply({ conversations, contacts:contacts.results || [], unreadCount:conversations.reduce((sum,item)=>sum+Number(item.unread_count||0),0) });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request,env)) return reply({ error:"Origem não autorizada." },403);
  const { user,error } = await requireUser(request,env);
  if (error) return error;
  if (!["atleta","treinador(a)"].includes(user.role)) return reply({ error:"Acesso não autorizado." },403);
  if (!await rateLimit(env,request,"conversation-create",15)) return reply({ error:"Muitas tentativas. Aguarde alguns minutos." },429);
  const data=await parseJson(request), contextType=String(data?.contextType||"general"), now=new Date().toISOString();
  await removeExpiredConversations(env,now);

  let trainerId="",athleteId="",contextKey="general",contextLabel="Conversa geral",contextVersion=null,snapshot={};
  if(contextType==="general"){
    const targetId=String(user.role==="atleta"?data?.trainerId||"":data?.athleteId||"");
    if(!idPattern.test(targetId))return reply({error:"Escolha uma pessoa vinculada à sua conta."},400);
    trainerId=user.role==="atleta"?targetId:user.user_id;
    athleteId=user.role==="atleta"?user.user_id:targetId;
  }else if(contextType==="workout"){
    const workoutId=String(data?.workoutId||"");
    if(!idPattern.test(workoutId))return reply({error:"Treino não encontrado."},404);
    const ownerCondition=user.role==="atleta"?"w.athlete_id=?":"w.trainer_id=?";
    const workout=await env.DB.prepare(`SELECT w.id,w.trainer_id,w.athlete_id,w.workout_date,w.title,w.modality,w.prescription,
        w.duration_minutes,w.distance_km,w.status
      FROM workouts w JOIN trainer_athletes ta ON ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active'
      WHERE w.id=? AND ${ownerCondition} AND w.status IN ('released','completed','missed') AND w.cancelled_at IS NULL`)
      .bind(workoutId,user.user_id).first();
    if(!workout)return reply({error:"Treino não encontrado em um vínculo ativo."},404);
    trainerId=workout.trainer_id;athleteId=workout.athlete_id;contextKey="workout:"+workout.id;
    snapshot={title:workout.title,workoutDate:workout.workout_date,modality:workout.modality,prescription:workout.prescription,
      durationMinutes:workout.duration_minutes,distanceKm:workout.distance_km};
    contextVersion=await sha256(JSON.stringify(snapshot));
    contextLabel=workout.title+" · "+workout.workout_date;
  }else if(contextType==="running_session"){
    const sessionId=String(data?.sessionId||"");
    if(!idPattern.test(sessionId))return reply({error:"Sessão não encontrada."},404);
    const ownerCondition=user.role==="atleta"?"s.athlete_id=?":"s.trainer_id=?";
    const session=await env.DB.prepare(`SELECT s.id,s.trainer_id,s.athlete_id,s.workout_date,s.title,s.duration_minutes,
        s.blocks_text,s.intensity_text,s.notes,p.version,p.published_at
      FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
      JOIN trainer_athletes ta ON ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active'
      WHERE s.id=? AND ${ownerCondition}`)
      .bind(sessionId,user.user_id).first();
    if(!session)return reply({error:"Sessão não encontrada em um vínculo ativo."},404);
    trainerId=session.trainer_id;athleteId=session.athlete_id;contextKey="running_session:"+session.id;contextVersion=String(session.version);
    snapshot={title:session.title,workoutDate:session.workout_date,durationMinutes:session.duration_minutes,blocks:session.blocks_text,
      intensity:session.intensity_text,notes:session.notes,publicationVersion:session.version};
    contextLabel=session.title+" · "+session.workout_date+" · publicação v"+session.version;
  }else return reply({error:"Contexto de conversa inválido."},400);

  const pair=await activePair(env,trainerId,athleteId);
  if(!pair)return reply({error:"A conversa exige vínculo ativo entre aluno e treinador."},403);
  const id=crypto.randomUUID(),expires=conversationRetentionExpiry(now);
  await env.DB.prepare(`INSERT OR IGNORE INTO conversations
    (id,trainer_id,athlete_id,context_type,context_key,context_label,context_version,context_snapshot_json,created_at,updated_at,retention_expires_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .bind(id,trainerId,athleteId,contextType,contextKey,contextLabel,contextVersion,JSON.stringify(snapshot),now,now,expires).run();
  const conversation=await env.DB.prepare(`SELECT id,context_type,context_label,context_version,context_snapshot_json
    FROM conversations WHERE trainer_id=? AND athlete_id=? AND context_key=?`)
    .bind(trainerId,athleteId,contextKey).first();
  if(!conversation)return reply({error:"Não foi possível iniciar a conversa."},500);
  return reply({conversation,created:conversation.id===id},conversation.id===id?201:200);
}
