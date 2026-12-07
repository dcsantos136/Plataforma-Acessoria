import { reply, requireUser, sameOrigin, parseJson, rateLimit } from "../../../_lib/auth.js";
import { accessibleConversation, conversationRetentionExpiry, notifyConversationMessage, removeExpiredConversations } from "../../../_lib/conversations.js";

const idPattern=/^[0-9a-f-]{36}$/i;

export async function onRequestGet({ request, env, params }) {
  const { user,error }=await requireUser(request,env);
  if(error)return error;
  if(!["atleta","treinador(a)"].includes(user.role))return reply({error:"Acesso não autorizado."},403);
  const conversationId=String(params?.id||"");
  if(!idPattern.test(conversationId))return reply({error:"Conversa não encontrada."},404);
  const now=new Date().toISOString();
  await removeExpiredConversations(env,now);
  const conversation=await accessibleConversation(env,conversationId,user,now);
  if(!conversation)return reply({error:"Conversa não encontrada ou vínculo inativo."},404);
  const readColumn=user.role==="atleta"?"athlete_last_read_seq":"trainer_last_read_seq";
  await env.DB.prepare(`UPDATE conversations SET ${readColumn}=(SELECT COALESCE(MAX(seq),0) FROM conversation_messages WHERE conversation_id=?)
    WHERE id=? AND retention_expires_at>? AND EXISTS (SELECT 1 FROM trainer_athletes ta
      WHERE ta.trainer_id=conversations.trainer_id AND ta.athlete_id=conversations.athlete_id AND ta.status='active')`)
    .bind(conversationId,conversationId,now).run();
  await env.DB.prepare(`UPDATE notifications SET read_at=COALESCE(read_at,?)
    WHERE recipient_user_id=? AND type='conversation_message' AND resource_id=?`)
    .bind(now,user.user_id,conversationId).run();
  const current=await accessibleConversation(env,conversationId,user,now);
  if(!current)return reply({error:"Conversa não encontrada ou vínculo inativo."},404);
  const beforeValue=new URL(request.url).searchParams.get("before");
  const before=beforeValue==null?null:Number(beforeValue);
  if(before!=null&&(!Number.isSafeInteger(before)||before<1))return reply({error:"Posição do histórico inválida."},400);
  const result=await env.DB.prepare(`SELECT m.id,m.seq,m.sender_id,m.body,m.created_at,u.name AS sender_name,
      CASE WHEN m.sender_id=? THEN
        CASE WHEN m.seq<=CASE WHEN c.trainer_id=? THEN c.athlete_last_read_seq ELSE c.trainer_last_read_seq END THEN 'read' ELSE 'sent' END
        ELSE 'read' END AS delivery_state
    FROM conversation_messages m JOIN users u ON u.id=m.sender_id JOIN conversations c ON c.id=m.conversation_id
    JOIN trainer_athletes ta ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
    WHERE m.conversation_id=? AND c.retention_expires_at>? AND (? IS NULL OR m.seq<?) ORDER BY m.seq DESC LIMIT 101`)
    .bind(user.user_id,user.user_id,conversationId,now,before,before).all();
  const otherId=user.role==="atleta"?current.trainer_id:current.athlete_id;
  const messages=result.results||[],hasMore=messages.length>100;
  if(hasMore)messages.pop();
  return reply({conversation:{id:current.id,context_type:current.context_type,context_label:current.context_label,
    context_version:current.context_version,context_snapshot_json:current.context_snapshot_json},
    messages:messages.reverse(),hasMore,nextBefore:messages.at(-1)?.seq??null,participantId:otherId});
}

export async function onRequestPost({ request, env, params }) {
  if(!await sameOrigin(request,env))return reply({error:"Origem não autorizada."},403);
  const { user,error }=await requireUser(request,env);
  if(error)return error;
  if(!["atleta","treinador(a)"].includes(user.role))return reply({error:"Acesso não autorizado."},403);
  if(!await rateLimit(env,request,"conversation-message",30))return reply({error:"Muitas tentativas. Aguarde alguns minutos."},429);
  const conversationId=String(params?.id||""),data=await parseJson(request);
  const body=typeof data?.body==="string"?data.body.trim():"",clientMessageId=String(data?.clientMessageId||"");
  if(!idPattern.test(conversationId))return reply({error:"Conversa não encontrada."},404);
  if(body.length<1||body.length>1500)return reply({error:"A mensagem deve ter de 1 a 1.500 caracteres."},400);
  if(!idPattern.test(clientMessageId))return reply({error:"Identificador de envio inválido."},400);
  const now=new Date().toISOString();
  const conversation=await accessibleConversation(env,conversationId,user,now);
  if(!conversation)return reply({error:"Conversa não encontrada ou vínculo inativo."},404);
  const existing=await env.DB.prepare(`SELECT id,created_at FROM conversation_messages
    WHERE conversation_id=? AND sender_id=? AND client_message_id=?`)
    .bind(conversationId,user.user_id,clientMessageId).first();
  if(existing)return reply({id:existing.id,created_at:existing.created_at,delivery_state:"sent",duplicate:true},200);

  const participantColumn=user.role==="atleta"?"athlete_id":"trainer_id";
  const messageId=crypto.randomUUID();
  const saved=await env.DB.prepare(`INSERT OR IGNORE INTO conversation_messages
    (id,conversation_id,sender_id,client_message_id,body,created_at)
    SELECT ?,c.id,?,?,?,? FROM conversations c JOIN trainer_athletes ta
      ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
    WHERE c.id=? AND c.${participantColumn}=? AND c.retention_expires_at>?`)
    .bind(messageId,user.user_id,clientMessageId,body,now,conversationId,user.user_id,now).run();
  const message=await env.DB.prepare(`SELECT id,created_at FROM conversation_messages
    WHERE conversation_id=? AND sender_id=? AND client_message_id=?`)
    .bind(conversationId,user.user_id,clientMessageId).first();
  if(!message)return reply({error:"Conversa não encontrada ou vínculo inativo."},404);
  if(saved.meta?.changes){
    const expires=conversationRetentionExpiry(now);
    await env.DB.prepare(`UPDATE conversations SET updated_at=?,retention_expires_at=? WHERE id=?
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=conversations.trainer_id
        AND ta.athlete_id=conversations.athlete_id AND ta.status='active')`)
      .bind(now,expires,conversationId).run();
    await notifyConversationMessage(env,conversation,user.user_id,now);
  }
  return reply({id:message.id,created_at:message.created_at,delivery_state:"sent",duplicate:!saved.meta?.changes},saved.meta?.changes?201:200);
}
