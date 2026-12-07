const HEALTH_COMMENT_PATTERN = /\b(dor(?:es)?|les[aã]o|machucad[oa]|ferid[oa]|sintoma|febre|tontura|desmaio|falta de ar|dor no peito|medicamento|rem[eé]dio|diagn[oó]stico|doen[cç]a|press[aã]o alta|tratamento m[eé]dico)\b/i;

function cleanComment(value) {
  const text = String(value || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ").trim().slice(0, 320);
  if (!text) return "";
  if (HEALTH_COMMENT_PATTERN.test(text)) return "[comentário omitido por segurança]";
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[e-mail omitido]")
    .replace(/(?:\+?\d[\d\s().-]{8,}\d)/g, "[telefone omitido]");
}

export async function findLinkedAthleteMentions(env, user, normalizedMessage) {
  if (user.role !== "treinador(a)") return [];
  const roster = await env.DB.prepare(`SELECT u.id,u.name FROM trainer_athletes ta
    JOIN users u ON u.id=ta.athlete_id
    WHERE ta.trainer_id=? AND ta.status='active' AND u.role='atleta'
      AND EXISTS (SELECT 1 FROM assessment_trainers member
        WHERE member.trainer_id=ta.trainer_id AND member.status='active')
    ORDER BY u.name COLLATE NOCASE LIMIT 200`).bind(user.user_id).all();
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return (roster.results || []).filter(person => {
    const name = String(person.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
    if (name.length < 3) return false;
    return new RegExp(`(^|[^a-z0-9])${escape(name)}($|[^a-z0-9])`).test(normalizedMessage);
  });
}

export async function loadAuthorizedAssistantContext(env, user, athleteId) {
  let athlete;
  let trainerId;
  let trainerName = null;
  if (user.role === "atleta") {
    if (athleteId !== user.user_id) return { status: "not_found" };
    athlete = await env.DB.prepare(`SELECT u.id,u.name,ap.assistant_context_consent_at
      FROM users u LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE u.id=? AND u.role='atleta'`).bind(user.user_id).first();
    const coach = await env.DB.prepare(`SELECT u.id,u.name FROM trainer_athletes ta
      JOIN users u ON u.id=ta.trainer_id WHERE ta.athlete_id=? AND ta.status='active'
      ORDER BY ta.is_primary DESC,ta.created_at DESC LIMIT 1`).bind(user.user_id).first();
    trainerId = coach?.id || null;
    trainerName = coach?.name || null;
  } else if (user.role === "treinador(a)") {
    athlete = await env.DB.prepare(`SELECT u.id,u.name,ap.assistant_context_consent_at
      FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
      LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE ta.trainer_id=? AND ta.athlete_id=? AND ta.status='active'
        AND u.role='atleta'
        AND EXISTS (SELECT 1 FROM assessment_trainers member
          WHERE member.trainer_id=ta.trainer_id AND member.status='active')`)
      .bind(user.user_id, athleteId).first();
    trainerId = user.user_id;
  } else {
    return { status: "not_found" };
  }

  if (!athlete) return { status: "not_found" };
  if (!athlete.assistant_context_consent_at) return { status: "consent_required" };

  const workoutScope = user.role === "atleta"
    ? "w.athlete_id=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')"
    : "w.athlete_id=? AND w.trainer_id=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')";
  const workoutBindings = user.role === "atleta" ? [athlete.id] : [athlete.id, trainerId];
  const workoutRows = await env.DB.prepare(`SELECT w.workout_date,w.title,w.modality,w.status,w.execution_outcome,
      w.recorded_duration_minutes,w.recorded_distance_km,
      COALESCE(f.execution_effort,f.effort) AS effort,f.body AS comment
    FROM workouts w
    LEFT JOIN workout_feedback f ON f.id=(SELECT latest.id FROM workout_feedback latest
      WHERE latest.workout_id=w.id AND latest.athlete_id=w.athlete_id
      ORDER BY COALESCE(latest.revision,0) DESC,latest.created_at DESC,latest.id DESC LIMIT 1)
    WHERE ${workoutScope} AND w.cancelled_at IS NULL
      AND w.status IN ('completed','missed') AND date(w.workout_date)>=date('now','-90 days')
      AND (lower(w.modality) LIKE '%corrid%' OR lower(w.modality)='running')
    ORDER BY w.workout_date DESC,w.created_at DESC LIMIT 8`).bind(...workoutBindings).all();

  const runningScope = user.role === "atleta"
    ? "s.athlete_id=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')"
    : "s.athlete_id=? AND s.trainer_id=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')";
  const runningBindings = user.role === "atleta" ? [athlete.id] : [athlete.id, trainerId];
  const runningRows = await env.DB.prepare(`SELECT s.workout_date,s.title,s.session_type,s.duration_minutes,
      r.outcome,r.effort,r.comment
    FROM running_publication_sessions s
    JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    WHERE ${runningScope} AND date(s.workout_date)>=date('now','-90 days')
    ORDER BY s.workout_date DESC,s.position LIMIT 8`).bind(...runningBindings).all();

  const workouts = (workoutRows.results || []).map(row => ({
    date: row.workout_date,
    session: String(row.title || "Corrida").slice(0, 100),
    outcome: row.execution_outcome || row.status,
    effort: row.effort == null ? null : Number(row.effort),
    durationMinutes: row.recorded_duration_minutes == null ? null : Number(row.recorded_duration_minutes),
    distanceKm: row.recorded_distance_km == null ? null : Number(row.recorded_distance_km),
    comment: cleanComment(row.comment)
  }));
  const plannedRunning = (runningRows.results || []).map(row => ({
    date: row.workout_date,
    session: String(row.title || row.session_type || "Corrida").slice(0, 100),
    outcome: row.outcome,
    effort: row.effort == null ? null : Number(row.effort),
    durationMinutes: row.duration_minutes == null ? null : Number(row.duration_minutes),
    comment: cleanComment(row.comment)
  }));

  const plannedWorkoutScope = user.role === "atleta"
    ? "w.athlete_id=? AND w.status='released' AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')"
    : "w.athlete_id=? AND w.trainer_id=? AND w.status IN ('planned','released') AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')";
  const plannedWorkoutBindings = user.role === "atleta" ? [athlete.id] : [athlete.id, trainerId];
  const upcomingWorkouts = await env.DB.prepare(`SELECT w.workout_date,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status
    FROM workouts w WHERE ${plannedWorkoutScope} AND w.cancelled_at IS NULL
      AND date(w.workout_date)>=date('now') AND date(w.workout_date)<=date('now','+14 days')
      AND (lower(w.modality) LIKE '%corrid%' OR lower(w.modality)='running')
    ORDER BY w.workout_date,w.created_at LIMIT 8`).bind(...plannedWorkoutBindings).all();

  const upcomingRunning = await env.DB.prepare(`SELECT s.workout_date,s.title,s.session_type,s.duration_minutes,
      s.blocks_text,s.intensity_text,s.pace_fast_seconds_per_km,s.pace_slow_seconds_per_km,s.notes
    FROM running_publication_sessions s
    JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    WHERE ${runningScope} AND date(s.workout_date)>=date('now') AND date(s.workout_date)<=date('now','+14 days')
      AND p.version=(SELECT MAX(latest.version) FROM running_publications latest
        WHERE latest.athlete_id=p.athlete_id AND latest.trainer_id=p.trainer_id AND latest.week_start=p.week_start AND latest.published_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM running_session_reports r WHERE r.session_id=s.id)
    ORDER BY s.workout_date,s.position LIMIT 8`).bind(...runningBindings).all();

  const agenda = [
    ...(upcomingWorkouts.results || []).map(row => ({
      date: row.workout_date, session: String(row.title || "Corrida").slice(0, 100),
      status: row.status === "planned" ? "rascunho do treinador" : "publicado",
      prescription: String(row.prescription || "").slice(0, 500),
      durationMinutes: row.duration_minutes == null ? null : Number(row.duration_minutes),
      distanceKm: row.distance_km == null ? null : Number(row.distance_km)
    })),
    ...(upcomingRunning.results || []).map(row => ({
      date: row.workout_date, session: String(row.title || row.session_type || "Corrida").slice(0, 100),
      status: "publicado", sessionType: row.session_type, durationMinutes: Number(row.duration_minutes),
      blocks: String(row.blocks_text || "").slice(0, 500), intensity: String(row.intensity_text || "").slice(0, 300),
      paceSecondsPerKm: row.pace_fast_seconds_per_km == null ? null : [Number(row.pace_fast_seconds_per_km), Number(row.pace_slow_seconds_per_km)],
      notes: String(row.notes || "").slice(0, 300)
    }))
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);

  return {
    status: "ok",
    data: {
      athleteName: athlete.name,
      trainerName: user.role === "treinador(a)" ? user.name : trainerName,
      periodDays: 90,
      agendaDays: 14,
      workouts,
      runningReports: plannedRunning,
      agenda
    }
  };
}

export function formatAssistantContext(context) {
  const parts = [
    `Nome do atleta: ${context.athleteName}`,
    context.trainerName ? `Treinador autenticado: ${context.trainerName}` : "",
    `Histórico: últimos ${context.periodDays} dias. Agenda: hoje e próximos ${context.agendaDays} dias. Registros concluídos/relatados são fatos registrados; itens da agenda são sessões previstas, não prova de execução. Os dados abaixo não são avaliação clínica.`,
    "Execuções registradas:",
    JSON.stringify(context.workouts),
    "Sessões publicadas de corrida com relato:",
    JSON.stringify(context.runningReports),
    "Agenda futura (somente sessões dentro do acesso autorizado; rascunhos são visíveis apenas ao treinador):",
    JSON.stringify(context.agenda)
  ].filter(Boolean);
  return parts.join("\n").slice(0, 9000);
}
