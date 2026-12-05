import { reply, parseJson, requireUser, sameOrigin } from "../../_lib/auth.js";

const validDays = value => Array.isArray(value) && value.length <= 7 &&
  value.every(day => Number.isInteger(day) && day >= 1 && day <= 7) &&
  new Set(value).size === value.length;

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  const row = await env.DB.prepare("SELECT weekly_availability FROM athlete_profiles WHERE user_id=?")
    .bind(user.user_id).first();
  let days = [];
  try {
    const parsed = JSON.parse(row?.weekly_availability || "[]");
    if (validDays(parsed)) days = parsed.sort((a, b) => a - b);
  } catch {}
  return reply({ days });
}

export async function onRequestPatch({ request, env }) {
  if (!await sameOrigin(request, env)) return reply({ error: "Origem não autorizada." }, 403);
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  const data = await parseJson(request);
  if (!validDays(data?.days)) {
    return reply({ error: "Selecione dias válidos da semana." }, 400);
  }
  const days = [...data.days].sort((a, b) => a - b);
  await env.DB.prepare(`INSERT INTO athlete_profiles (user_id,weekly_availability) VALUES (?,?)
    ON CONFLICT(user_id) DO UPDATE SET weekly_availability=excluded.weekly_availability`)
    .bind(user.user_id, JSON.stringify(days)).run();
  return reply({ ok: true, days });
}
