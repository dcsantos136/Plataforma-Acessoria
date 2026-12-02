import { parseJson, reply, requireUser, sameOrigin } from "../../_lib/auth.js";
import { notifyWorkoutPublished } from "../../_lib/notifications.js";

const activeLink = `EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=workouts.trainer_id
  AND ta.athlete_id=workouts.athlete_id AND ta.status='active')`;

export async function onRequestPost({ request, env }) {
  if (!await sameOrigin(request,env)) return reply({ error:"Origem não autorizada." },403);
  const { user,error } = await requireUser(request,env,"treinador(a)");
  if (error) return error;
  const data = await parseJson(request);
  const id = data?.id, replacement = data?.replacementId || null;
  const valid = value => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
  if (!valid(id) || (replacement !== null && (!valid(replacement) || replacement === id))) {
    return reply({ error:"Selecione treinos válidos." },400);
  }
  const trainer = user.user_id, now = new Date().toISOString();
  const cancel = env.DB.prepare(`UPDATE workouts SET cancelled_at=?,replacement_id=?
    WHERE id=? AND trainer_id=? AND status='released' AND cancelled_at IS NULL AND ${activeLink}
    AND (? IS NULL OR EXISTS (SELECT 1 FROM workouts draft WHERE draft.id=? AND draft.trainer_id=workouts.trainer_id
      AND draft.athlete_id=workouts.athlete_id AND draft.status='planned' AND draft.cancelled_at IS NULL))`)
    .bind(now,replacement,id,trainer,replacement,replacement);
  const result = replacement ? (await env.DB.batch([cancel,env.DB.prepare(`UPDATE workouts SET status='released'
    WHERE id=? AND trainer_id=? AND status='planned' AND cancelled_at IS NULL
    AND EXISTS (SELECT 1 FROM workouts original WHERE original.id=? AND original.trainer_id=workouts.trainer_id
      AND original.athlete_id=workouts.athlete_id AND original.replacement_id=workouts.id AND original.cancelled_at=?)`)
    .bind(replacement,trainer,id,now)]))[0] : await cancel.run();
  if (!result.meta?.changes) {
    const previous = await env.DB.prepare(`SELECT cancelled_at,replacement_id FROM workouts WHERE id=? AND trainer_id=? AND ${activeLink}`)
      .bind(id,trainer).first();
    if (!previous) return reply({ error:"Treino não encontrado na sua carteira ativa." },404);
    if (!previous.cancelled_at || previous.replacement_id !== replacement) {
      return reply({ error:"O treino já foi registrado, alterado ou o rascunho escolhido não está disponível." },409);
    }
    if (replacement) await notifyWorkoutPublished(env,replacement,trainer);
    return reply({ ok:true,replayed:true });
  }
  if (replacement) await notifyWorkoutPublished(env,replacement,trainer);
  return reply({ ok:true });
}
