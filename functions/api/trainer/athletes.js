import { baseUrl, randomToken, reply, parseJson, requireUser, sameOrigin, sha256, rateLimit } from "../../_lib/auth.js";
import { emailIsConfigured, sendAthleteInvitation } from "../../_lib/email.js";

function pendingInvitations(db, trainerId) {
  return db.prepare("SELECT id,email,created_at,expires_at FROM athlete_invitations WHERE trainer_id=? AND status='pending' AND expires_at>? ORDER BY created_at DESC")
    .bind(trainerId,new Date().toISOString()).all();
}

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "treinador(a)"); if (error) return error;
  if (new URL(request.url).searchParams.get("view") === "roster") {
    const [roster, invitations] = await Promise.all([
      env.DB.prepare(`SELECT u.id,u.name,ta.status,(u.profile_photo IS NOT NULL OR u.profile_photo_key IS NOT NULL) AS has_photo,
        ap.health_data_consent_at IS NOT NULL AS profile_shared,
        CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,
        CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ta.training_level END AS training_level
        FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
        LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
        WHERE ta.trainer_id=? ORDER BY u.name COLLATE NOCASE,u.id`).bind(user.user_id).all(),
      pendingInvitations(env.DB,user.user_id),
    ]);
    return reply({ athletes: roster.results, invitations: invitations.results, emailConfigured: emailIsConfigured(env) });
  }
  const [rows, invitations] = await Promise.all([
    env.DB.prepare("SELECT u.id,u.name,u.email,u.gender,ta.status,ta.created_at,(SELECT COUNT(*) FROM workouts w WHERE w.trainer_id=ta.trainer_id AND w.athlete_id=ta.athlete_id AND w.status='completed') AS completed,(SELECT w.workout_date FROM workouts w WHERE w.trainer_id=ta.trainer_id AND w.athlete_id=ta.athlete_id AND w.workout_date>=date('now') AND w.cancelled_at IS NULL ORDER BY w.workout_date LIMIT 1) AS next_workout,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN 1 ELSE 0 END AS profile_shared,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.birth_date END AS birth_date,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.weight_kg END AS weight_kg,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.height_cm END AS height_cm,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.health_notes ELSE '' END AS health_notes,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_goal END AS training_goal,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.goal_target_date END AS goal_target_date,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.training_group END AS training_group,CASE WHEN ap.health_data_consent_at IS NOT NULL THEN ap.primary_modality END AS primary_modality,CASE WHEN ta.status='active' THEN COALESCE(ap.weekly_availability,'[]') END AS weekly_availability,ap.profile_completed_at FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id LEFT JOIN athlete_profiles ap ON ap.user_id=u.id WHERE ta.trainer_id=? ORDER BY u.name COLLATE NOCASE").bind(user.user_id).all(),
    pendingInvitations(env.DB,user.user_id),
  ]);
  return reply({ athletes: rows.results || [], invitations: invitations.results || [], emailConfigured: emailIsConfigured(env) });
}

export async function onRequestDelete({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "treinador(a)");
  if (error) return error;
  const data = await parseJson(request);
  const result = await env.DB.prepare("UPDATE athlete_invitations SET status='revoked' WHERE id=? AND trainer_id=? AND status='pending' AND expires_at>?")
    .bind(String(data?.id || ""),user.user_id,new Date().toISOString()).run();
  if (!result.meta.changes) return reply({error:"Este convite não está mais pendente."},409);
  return reply({ok:true});
}

export const onRequestPatch = context => sendInvitation(context, true);
export const onRequestPost = context => sendInvitation(context, false);

async function sendInvitation({ request, env }, editing) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "treinador(a)"); if (error) return error;
  if (!await rateLimit(env,request,"athlete-invite",10)) return reply({error:"Muitos convites em pouco tempo. Tente novamente mais tarde."},429,{"retry-after":"900"});
  const d = await parseJson(request), email = String(d?.email || "").trim(), normalized = email.toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply({ error: "Informe um e-mail válido." }, 400);
  const athlete = await env.DB.prepare("SELECT id,name,role FROM users WHERE email_normalized=?").bind(normalized).first();
  if (athlete && athlete.role !== "atleta") return reply({ error: "Esse e-mail já pertence a uma conta de treinador." }, 409);
  if (athlete) {
    const active = await env.DB.prepare("SELECT 1 AS found FROM trainer_athletes WHERE trainer_id=? AND athlete_id=? AND status='active'").bind(user.user_id,athlete.id).first();
    if (active) return reply({ error: "Esse atleta já faz parte da sua equipe." }, 409);
  }
  const trainer = await env.DB.prepare("SELECT name FROM users WHERE id=?").bind(user.user_id).first();
  const id = crypto.randomUUID(), token = randomToken(32), expiresAt = new Date(Date.now() + 7 * 86400000).toISOString();
  const now = new Date().toISOString();
  const revoke = editing
    ? env.DB.prepare(`UPDATE athlete_invitations SET status='revoked'
        WHERE id=? AND trainer_id=? AND status='pending' AND expires_at>?
        AND NOT EXISTS (SELECT 1 FROM athlete_invitations other WHERE other.trainer_id=?
          AND other.email_normalized=? AND other.status='pending' AND other.expires_at>? AND other.id<>?)`)
        .bind(String(d.id || ""),user.user_id,now,user.user_id,normalized,now,String(d.id || ""))
    : env.DB.prepare("UPDATE athlete_invitations SET status='revoked' WHERE trainer_id=? AND email_normalized=? AND status='pending'")
        .bind(user.user_id,normalized);
  const insert = env.DB.prepare(`INSERT INTO athlete_invitations (id,trainer_id,athlete_id,email,email_normalized,token_hash,expires_at)
    SELECT ?,?,?,?,?,?,? ${editing ? "WHERE changes()=1" : ""}`)
    .bind(id,user.user_id,athlete?.id || null,email,normalized,await sha256(token),expiresAt);
  const cleanup = env.DB.prepare("UPDATE athlete_invitations SET status='revoked' WHERE trainer_id=? AND email_normalized=? AND status='pending' AND expires_at<=?")
    .bind(user.user_id,normalized,now);
  const results = await env.DB.batch(editing ? [cleanup,revoke,insert] : [revoke,insert]);
  if (!results.at(-1).meta.changes) return reply({error:"Convite indisponível ou já existe um convite pendente para este e-mail."},409);
  const inviteUrl = baseUrl(request,env) + "/app.html#convite=" + encodeURIComponent(token);
  let sent = false;
  if (emailIsConfigured(env)) {
    try {
      await sendAthleteInvitation(env,{to:email,trainerName:trainer?.name || "Seu treinador",inviteUrl,expiresAt,invitationId:id});
      sent = true;
    } catch {}
  }
  return reply({ invitation:{id,email,expiresAt},sent,inviteUrl },201);
}
