import { reply, requireUser, sameOrigin, parseJson } from "../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env);
  if (error) return error;
  const url = new URL(request.url);
  const unreadOnly = url.searchParams.get("filter") === "unread";
  const requestedLimit = Number(url.searchParams.get("limit"));
  const limit = Number.isInteger(requestedLimit) ? Math.max(1,Math.min(requestedLimit,100)) : 8;
  const requestedOffset=Number(url.searchParams.get("offset"));
  const offset=Number.isInteger(requestedOffset)?Math.max(0,Math.min(requestedOffset,1000000)):0;
  const now=new Date().toISOString();
  const [rows,count] = await Promise.all([
    env.DB.prepare(`SELECT n.id,n.type,n.title,n.body,n.resource_type,n.resource_id,n.context_date,n.created_at,n.read_at,
      a.name AS actor_name,a.role AS actor_role
      FROM notifications n LEFT JOIN users a ON a.id=n.actor_user_id
      WHERE n.recipient_user_id=? AND (?=0 OR n.read_at IS NULL)
        AND (n.type<>'conversation_message' OR EXISTS (
          SELECT 1 FROM conversations c JOIN trainer_athletes ta
            ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
          WHERE c.id=n.resource_id AND c.retention_expires_at>? AND (c.athlete_id=? OR c.trainer_id=?)))
      ORDER BY n.created_at DESC,n.id DESC LIMIT ? OFFSET ?`).bind(user.user_id,unreadOnly?1:0,now,user.user_id,user.user_id,limit+1,offset).all(),
    env.DB.prepare(`SELECT COUNT(*) AS count FROM notifications n WHERE n.recipient_user_id=? AND n.read_at IS NULL
        AND (n.type<>'conversation_message' OR EXISTS (
          SELECT 1 FROM conversations c JOIN trainer_athletes ta
            ON ta.trainer_id=c.trainer_id AND ta.athlete_id=c.athlete_id AND ta.status='active'
          WHERE c.id=n.resource_id AND c.retention_expires_at>? AND (c.athlete_id=? OR c.trainer_id=?)))`)
      .bind(user.user_id,now,user.user_id,user.user_id).first(),
  ]);
  const notifications=rows.results||[];
  const hasMore=notifications.length>limit;
  if(hasMore)notifications.pop();
  return reply({ notifications, unreadCount: Number(count?.count || 0), hasMore, nextOffset:offset+notifications.length });
}

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request,env)) return reply({ error:"Origem não autorizada." },403);
  const { user, error } = await requireUser(request,env);
  if (error) return error;
  const data = await parseJson(request);
  if (data?.action === "read-all") {
    await env.DB.prepare("UPDATE notifications SET read_at=? WHERE recipient_user_id=? AND read_at IS NULL")
      .bind(new Date().toISOString(),user.user_id).run();
    return reply({ ok:true });
  }
  const id = String(data?.id || "");
  if (data?.action !== "read" || !id || id.length > 80) return reply({ error:"Aviso inválido." },400);
  await env.DB.prepare("UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND recipient_user_id=?")
    .bind(new Date().toISOString(),id,user.user_id).run();
  return reply({ ok:true });
}
