import { reply, requireUser } from "../../_lib/auth.js";
import { loadAthletePerformance } from "../../_lib/athlete-performance.js";

export async function onRequestGet({ request, env }) {
  const { user, error } = await requireUser(request, env, "atleta");
  if (error) return error;
  const data = await loadAthletePerformance(env, user);
  const { insightNotes, ...visible } = data;
  return reply({...visible, insightEnabled:env.GEMINI_DATA_TIER==="paid" && env.ASSISTANT_PERSONAL_CONTEXT_ENABLED==="true"});
}
