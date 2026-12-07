export const conversationRetentionExpiry = now => {
  const expiry = new Date(now);
  expiry.setUTCMonth(expiry.getUTCMonth() + 12);
  return expiry.toISOString();
};

export async function removeExpiredConversations(env, now) {
  await env.DB.prepare(`DELETE FROM notifications WHERE type='conversation_message' AND resource_id IN
    (SELECT id FROM conversations WHERE retention_expires_at<=?)`).bind(now).run();
  await env.DB.prepare("DELETE FROM conversations WHERE retention_expires_at<=?").bind(now).run();
}

export async function accessibleConversation(env, conversationId, user, now) {
  if (user.role === "atleta") {
    return env.DB.prepare(`SELECT c.* FROM conversations c JOIN trainer_athletes ta
      ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
      WHERE c.id=? AND c.athlete_id=? AND c.retention_expires_at>?`)
      .bind(conversationId, user.user_id, now).first();
  }
  if (user.role === "treinador(a)") {
    return env.DB.prepare(`SELECT c.* FROM conversations c JOIN trainer_athletes ta
      ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
      WHERE c.id=? AND c.trainer_id=? AND c.retention_expires_at>?`)
      .bind(conversationId, user.user_id, now).first();
  }
  return null;
}

export async function notifyConversationMessage(env, conversation, senderId, now) {
  const recipientId = senderId === conversation.athlete_id ? conversation.trainer_id : conversation.athlete_id;
  const actor = await env.DB.prepare(`SELECT u.name FROM users u WHERE u.id=? AND EXISTS (
    SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=? AND ta.athlete_id=? AND ta.status='active')`)
    .bind(senderId,conversation.trainer_id,conversation.athlete_id).first();
  if (!actor) return;
  await env.DB.prepare(`INSERT INTO notifications
    (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at)
    VALUES (?,?,?,'conversation_message',?,'Você recebeu uma mensagem. Abra Conversas para ler.','conversation',?,NULL,?)
    ON CONFLICT(recipient_user_id,type,resource_id) DO UPDATE SET
      actor_user_id=excluded.actor_user_id,title=excluded.title,body=excluded.body,
      created_at=excluded.created_at,read_at=NULL`)
    .bind(crypto.randomUUID(),recipientId,senderId,"Nova mensagem · "+actor.name,conversation.id,now).run();
}
