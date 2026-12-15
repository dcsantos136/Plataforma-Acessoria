import {enabled,authorized,gemma} from "./gemma.js";
import { panelToday, shiftPanelDate, summarizeExecutions } from "./panel.js";

const HEALTH_COMMENT_PATTERN = /\b(dor(?:es)?|les(?:[aã]o|[oõ]es|ionad[oa]s?)|machucad[oa]s?|ferid[oa]s?|sintomas?|febre|tontura|desmaio|falta de ar|dor no peito|medicamentos?|rem[eé]dios?|diagn[oó]sticos?|doen[cç]as?|press[aã]o alta|tratamento m[eé]dico)\b/i;

export function cleanComment(value, limit = 320) {
  const text = String(value || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ").trim();
  if (!text) return "";
  if (HEALTH_COMMENT_PATTERN.test(text)) return "[comentário omitido por segurança]";
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[e-mail omitido]")
    .replace(/(?:\+?\d[\d\s().-]{8,}\d)/g, "[telefone omitido]")
    .slice(0, limit);
}

function historySummary(rows, start, end) {
  const recent = rows.filter(row => row.workout_date >= start && row.workout_date <= end);
  const counts = { completed: 0, partial: 0, missed: 0, replaced: 0 };
  for (const { outcome } of recent) counts[outcome] += 1;
  const executed = recent.filter(row => row.outcome === "completed" || row.outcome === "partial");
  const { duration, distance } = summarizeExecutions(executed);
  const efforts = executed.map(row => row.effort).filter(Number.isFinite);
  return {
    start, end, ...counts,
    actualDurationMinutes: duration,
    actualDistanceKm: distance,
    effort: {
      mean: efforts.length ? Number((efforts.reduce((total, value) => total + value, 0) / efforts.length).toFixed(1)) : null,
      measured: efforts.length
    }
  };
}

export async function authorizedCoachRoster(env,user) {
  if (user.role!=="treinador(a)" || !enabled(env)) return [];
  const athletes = await env.DB.prepare(`SELECT DISTINCT u.id,u.name
    FROM trainer_athletes ta JOIN users u ON u.id=ta.athlete_id
    JOIN athlete_profiles ap ON ap.user_id=u.id
    WHERE ta.trainer_id=? AND ta.status='active' AND u.role='atleta' AND length(ap.assistant_context_consent_at)>0
      AND (substr(ap.assistant_context_consent_at,1,4)='cf1:')=${gemma(env)?1:0}
      AND EXISTS (SELECT 1 FROM assessment_trainers member
        WHERE member.trainer_id=ta.trainer_id AND member.status='active')
    ORDER BY u.name COLLATE NOCASE,u.id`).bind(user.user_id).all();
  return athletes.results || [];
}

export async function findLinkedAthleteMentions(env, user, normalizedMessage) {
  if (user.role !== "treinador(a)") return [];
  const roster = await env.DB.prepare(`SELECT DISTINCT u.id,u.name FROM trainer_athletes ta
    JOIN users u ON u.id=ta.athlete_id
    WHERE ta.trainer_id=? AND ta.status='active' AND u.role='atleta'
      AND EXISTS (SELECT 1 FROM assessment_trainers member
        WHERE member.trainer_id=ta.trainer_id AND member.status='active')
    ORDER BY u.name COLLATE NOCASE,u.id`).bind(user.user_id).all();
  const words=value=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase()
    .match(/[\p{L}\p{N}]+/gu)?.join(" ")||"";
  const query=" "+words(normalizedMessage)+" ";
  const indexed=roster.results.map(person=>({person,name:words(person.name)}));
  const exact=indexed.filter(({name})=>name && query.includes(" "+name+" "));
  if(exact.length) return exact.map(({person})=>person);
  const tokens=new Set(query.split(" "));
  return indexed.filter(({name})=>{
    const first=name.split(" ")[0];
    return first.length>=3 && tokens.has(first);
  }).map(({person})=>person);
}

export async function authorizeAssistantAthlete(env, user, athleteId) {
  let athlete;
  let trainerId;
  let trainerName = null;
  if (user.role === "atleta") {
    if (athleteId !== user.user_id) return { status: "not_found" };
    athlete = await env.DB.prepare(`SELECT u.id,u.name,ap.assistant_context_consent_at
      FROM users u LEFT JOIN athlete_profiles ap ON ap.user_id=u.id
      WHERE u.id=? AND u.role='atleta'`).bind(user.user_id).first();
    const coach = await env.DB.prepare(`SELECT u.name FROM trainer_athletes ta
      JOIN users u ON u.id=ta.trainer_id WHERE ta.athlete_id=? AND ta.status='active'
      ORDER BY ta.is_primary DESC,ta.created_at DESC LIMIT 1`).bind(user.user_id).first();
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
  if (!authorized(env,athlete.assistant_context_consent_at)) return { status: "consent_required" };

  return {status:"ok",athlete,trainerId,trainerName};
}

export async function loadAuthorizedAssistantContext(env, user, athleteId, focusedWorkoutId = null) {
  const access=await authorizeAssistantAthlete(env,user,athleteId);
  if (access.status!=="ok") return access;
  const {athlete,trainerId,trainerName}=access;
  const today = panelToday();
  const historyStart = shiftPanelDate(today, -89);
  const agendaEnd = shiftPanelDate(today, 14);
  const activeWorkoutLink = "EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')";
  const workoutScope = `w.athlete_id=? ${user.role === "treinador(a)" ? "AND w.trainer_id=?" : ""} AND ${activeWorkoutLink}
    ${gemma(env) ? "AND NOT EXISTS (SELECT 1 FROM device_activities private WHERE private.linked_workout_id=w.id AND private.user_id=w.athlete_id)" : ""}`;
  const workoutBindings = user.role === "atleta" ? [athlete.id] : [athlete.id, trainerId];

  let focusedWorkout = null;
  if (focusedWorkoutId) {
    if (typeof focusedWorkoutId !== "string" || focusedWorkoutId.length > 80) return { status: "workout_not_found" };
    const focusScope = user.role === "atleta" ? `${workoutScope} AND w.status IN ('released','completed','missed')` : workoutScope;
    const row = await env.DB.prepare(`SELECT w.title,w.workout_date,w.modality,w.status,
        CASE WHEN w.status IN ('planned','released') THEN w.duration_minutes ELSE w.prescribed_duration_minutes END AS duration_minutes,
        CASE WHEN w.status IN ('planned','released') THEN w.distance_km ELSE w.prescribed_distance_km END AS distance_km,
        w.prescription,t.name AS trainer_name,w.execution_outcome,w.recorded_duration_minutes,w.recorded_distance_km
      FROM workouts w JOIN users t ON t.id=w.trainer_id
      WHERE ${focusScope} AND w.cancelled_at IS NULL AND w.id=?`).bind(...workoutBindings, focusedWorkoutId).first();
    if (!row) return { status: "workout_not_found" };
    focusedWorkout = {
      title: cleanComment(row.title, 120) || "Treino", date: row.workout_date,
      modality: cleanComment(row.modality, 60) || "Corrida", status: row.status,
      prescribedDurationMinutes: row.duration_minutes, prescribedDistanceKm: row.distance_km,
      actualDurationMinutes: row.recorded_duration_minutes, actualDistanceKm: row.recorded_distance_km,
      outcome: row.execution_outcome,
      prescription: cleanComment(row.prescription), trainerName: cleanComment(row.trainer_name, 120),
    };
  }

  const workoutRows = await env.DB.prepare(`SELECT w.workout_date,w.title,t.name AS trainer_name,
      COALESCE(w.execution_outcome,w.status) AS outcome,w.prescribed_duration_minutes,w.prescribed_distance_km,
      COALESCE(w.recorded_duration_minutes,ROUND(activity.duration_seconds / 60.0,1)) AS duration_minutes,
      COALESCE(w.recorded_distance_km,ROUND(activity.distance_meters / 1000.0,3)) AS distance_km,
      COALESCE(f.execution_effort,f.effort) AS effort,f.body AS comment
    FROM workouts w JOIN users t ON t.id=w.trainer_id
    LEFT JOIN device_activities activity ON activity.id=(SELECT d.id FROM device_activities d
      WHERE d.linked_workout_id=w.id AND d.user_id=w.athlete_id ORDER BY d.imported_at DESC,d.id DESC LIMIT 1)
    LEFT JOIN workout_feedback f ON f.id=(SELECT latest.id FROM workout_feedback latest
      WHERE latest.workout_id=w.id AND latest.athlete_id=w.athlete_id
      ORDER BY COALESCE(latest.revision,0) DESC,latest.created_at DESC,latest.id DESC LIMIT 1)
    WHERE ${workoutScope} AND w.cancelled_at IS NULL
      AND w.status IN ('completed','missed') AND w.workout_date BETWEEN ? AND ?
      AND (lower(w.modality) LIKE '%corrid%' OR lower(w.modality)='running')
    ORDER BY w.workout_date DESC,w.created_at DESC,w.id DESC`).bind(...workoutBindings, historyStart, today).all();

  const runningScope = user.role === "atleta"
    ? "s.athlete_id=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')"
    : "s.athlete_id=? AND s.trainer_id=? AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')";
  const runningBindings = user.role === "atleta" ? [athlete.id] : [athlete.id, trainerId];
  const runningRows = await env.DB.prepare(`WITH reports AS (
    SELECT s.workout_date,s.title,s.session_type,s.duration_minutes AS prescribed_duration_minutes,
      t.name AS trainer_name,r.outcome,r.effort,r.comment,
      ROW_NUMBER() OVER (PARTITION BY s.trainer_id,p.week_start,s.workout_date ORDER BY p.version DESC,s.id DESC) AS version_rank
    FROM running_publication_sessions s
    JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    JOIN users t ON t.id=s.trainer_id
    WHERE ${runningScope} AND s.workout_date BETWEEN ? AND ?
  ) SELECT * FROM reports WHERE version_rank=1 ORDER BY workout_date DESC,trainer_name`)
    .bind(...runningBindings, historyStart, today).all();

  const workoutResults = workoutRows.results || [];
  const runningResults = runningRows.results || [];
  const toExecution = row => ({
    date: row.workout_date,
    session: cleanComment(row.title || row.session_type, 100) || "Corrida",
    trainerName: cleanComment(row.trainer_name, 120),
    outcome: row.outcome,
    effort: row.effort,
    prescribedDurationMinutes: row.prescribed_duration_minutes,
    prescribedDistanceKm: row.prescribed_distance_km ?? null,
    actualDurationMinutes: row.duration_minutes ?? null,
    actualDistanceKm: row.distance_km ?? null,
    comment: cleanComment(row.comment)
  });
  const workouts = workoutResults.slice(0, 8).map(toExecution);
  const plannedRunning = runningResults.slice(0, 8).map(toExecution);
  const executionRows = [...workoutResults, ...runningResults];

  const visibleStatus = user.role === "atleta" ? "w.status='released'" : "w.status IN ('planned','released')";
  const upcomingWorkouts = await env.DB.prepare(`SELECT w.workout_date,w.title,w.prescription,w.duration_minutes,w.distance_km,w.status,t.name AS trainer_name
    FROM workouts w JOIN users t ON t.id=w.trainer_id
    WHERE ${workoutScope} AND ${visibleStatus} AND w.cancelled_at IS NULL AND w.workout_date BETWEEN ? AND ?
      AND (lower(w.modality) LIKE '%corrid%' OR lower(w.modality)='running')
    ORDER BY w.workout_date,w.created_at LIMIT 9`).bind(...workoutBindings, today, agendaEnd).all();

  const upcomingRunning = await env.DB.prepare(`SELECT s.workout_date,s.title,s.session_type,s.duration_minutes,
      s.blocks_text,s.intensity_text,s.pace_fast_seconds_per_km,s.pace_slow_seconds_per_km,s.notes,t.name AS trainer_name
    FROM running_publication_sessions s
    JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    JOIN users t ON t.id=s.trainer_id
    WHERE ${runningScope} AND s.workout_date BETWEEN ? AND ?
      AND p.version=(SELECT MAX(latest.version) FROM running_publications latest
        WHERE latest.athlete_id=p.athlete_id AND latest.trainer_id=p.trainer_id AND latest.week_start=p.week_start AND latest.published_at IS NOT NULL)
      AND NOT EXISTS (SELECT 1 FROM running_session_reports r WHERE r.session_id=s.id)
    ORDER BY s.workout_date,s.position LIMIT 9`).bind(...runningBindings, today, agendaEnd).all();

  const agendaResults = [
    ...(upcomingWorkouts.results || []).map(row => ({
      date: row.workout_date, session: cleanComment(row.title, 100) || "Corrida",
      trainerName: cleanComment(row.trainer_name, 120),
      status: row.status === "planned" ? "rascunho do treinador" : "publicado",
      prescription: cleanComment(row.prescription, 350),
      prescribedDurationMinutes: row.duration_minutes, prescribedDistanceKm: row.distance_km
    })),
    ...(upcomingRunning.results || []).map(row => ({
      date: row.workout_date, session: cleanComment(row.title || row.session_type, 100) || "Corrida",
      trainerName: cleanComment(row.trainer_name, 120),
      status: "publicado", sessionType: row.session_type, prescribedDurationMinutes: row.duration_minutes,
      blocks: cleanComment(row.blocks_text, 350), intensity: cleanComment(row.intensity_text, 120),
      paceSecondsPerKm: row.pace_fast_seconds_per_km == null ? null : [Number(row.pace_fast_seconds_per_km), Number(row.pace_slow_seconds_per_km)],
      notes: cleanComment(row.notes, 200)
    }))
  ].sort((a, b) => a.date.localeCompare(b.date));
  const agenda = agendaResults.slice(0, 8);

  return {
    status: "ok",
    data: {
      athleteName: cleanComment(athlete.name, 120),
      trainerName: cleanComment(user.role === "treinador(a)" ? user.name : trainerName, 120),
      periodDays: 90,
      agendaDays: 14,
      agendaPeriod: { start: today, end: agendaEnd },
      history: {
        fullPeriod: historySummary(executionRows, historyStart, today),
        lastSevenCompletedDays: historySummary(executionRows, shiftPanelDate(today, -7), shiftPanelDate(today, -1)),
        previousSevenDays: historySummary(executionRows, shiftPanelDate(today, -14), shiftPanelDate(today, -8)),
        lastTwentyEightCompletedDays: historySummary(executionRows, shiftPanelDate(today, -28), shiftPanelDate(today, -1)),
        previousTwentyEightDays: historySummary(executionRows, shiftPanelDate(today, -56), shiftPanelDate(today, -29))
      },
      workouts,
      runningReports: plannedRunning,
      workoutsTruncated: workoutResults.length > 8,
      runningReportsTruncated: runningResults.length > 8,
      agenda,
      agendaTruncated: agendaResults.length > 8,
      focusedWorkout
    }
  };
}

export function formatAssistantContext(context) {
  const parts = [
    `Nome do atleta: ${context.athleteName}`,
    context.trainerName ? `Treinador de referência: ${context.trainerName}` : "",
    "Resumos do histórico autorizado por período. Duração e distância somam medidas realizadas em registros concluídos ou parciais; measured indica a cobertura e null indica ausência de medida. Sessões sem registro ficam fora dos totais. O relato da Calculadora informa resultado e esforço, sem medir duração ou distância realizada.",
    JSON.stringify(context.history),
    context.focusedWorkout ? "Treino aberto na tela da pergunta:" : "",
    context.focusedWorkout ? JSON.stringify(context.focusedWorkout) : "",
    `Agenda de ${context.agendaPeriod.start} a ${context.agendaPeriod.end}. Sessão planejada ou publicada não comprova execução.`,
    context.agendaTruncated ? "A agenda contém somente as primeiras oito sessões disponíveis." : "",
    JSON.stringify(context.agenda),
    "Registros recentes (até oito de cada fonte). Use os resumos para os totais do período completo. Para outros recortes, estas listas podem ser apenas exemplos.",
    JSON.stringify({ executions: context.workouts, sessionReports: context.runningReports })
  ].filter(Boolean);
  return parts.join("\n");
}
