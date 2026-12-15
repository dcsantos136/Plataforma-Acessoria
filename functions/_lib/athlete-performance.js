import {enabled,authorized,gemma} from "./gemma.js";
import { panelToday, shiftPanelDate } from "./panel.js";
import { cleanComment } from "./assistant-context.js";

const number = value => value == null ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const round = (value, places = 1) => Number(value.toFixed(places));
const completed = row => row.outcome === "completed";
const measuredExecution = row => row.outcome === "completed" || row.outcome === "partial";
const monday = date => shiftPanelDate(date, -((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7));
const isRunning = row => /corrid|running/i.test(row.modality || "");

export function summarizePerformance(rows, today = panelToday()) {
  const weekStart = monday(today), weekEnd = shiftPanelDate(weekStart, 6);
  const week = rows.filter(row => row.date >= weekStart && row.date <= weekEnd);
  const due = week.filter(row => row.date <= today);
  const done = week.filter(completed), doneDue = due.filter(completed);
  const measured = rows.filter(row => row.date <= today && measuredExecution(row));
  const weekMeasured = measured.filter(row => row.date >= weekStart && row.date <= weekEnd);
  const sum = (items, key, places) => {
    const valid = items.map(row => number(row[key])).filter(value => value !== null && value > 0);
    return { value: valid.length ? round(valid.reduce((a, b) => a + b, 0), places) : null, measured: valid.length };
  };
  const effort = weekMeasured.map(row => number(row.effort)).filter(value => value !== null && value >= 0 && value <= 10);
  const distance = sum(weekMeasured, "actualDistanceKm", 3), duration = sum(weekMeasured, "actualDurationMinutes", 1);
  const paceRows = weekMeasured.filter(row => isRunning(row) && number(row.actualDistanceKm) > 0 && number(row.actualDurationMinutes) > 0);
  const paceMinutes = paceRows.reduce((total, row) => total + Number(row.actualDurationMinutes), 0);
  const paceKm = paceRows.reduce((total, row) => total + Number(row.actualDistanceKm), 0);
  const weeks = [3, 2, 1, 0].map(offset => {
    const start = shiftPanelDate(weekStart, -7 * offset), end = shiftPanelDate(start, 6);
    const sessions = measured.filter(row => row.date >= start && row.date <= end);
    return { start, end, inProgress: offset === 0 && today < end, distance: sum(sessions, "actualDistanceKm", 3), completed: sessions.length };
  });
  const upcoming = rows.filter(row => row.date >= today && row.outcome === "unrecorded").sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const todayCompleted = measured.filter(row => row.date === today).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const missed = due.filter(row => row.outcome === "missed");
  const scenario = todayCompleted.length ? "workout_completed" : upcoming.some(row => row.date === today) ? "workout_today"
    : missed.length >= 2 ? "low_consistency" : rows.length === 0 ? "new_athlete"
    : upcoming.length ? "rest_day" : "no_workout";
  const total = week.length, dueTotal = due.length;
  return {
    today, week: { start: weekStart, end: weekEnd, total, completed: done.length,
      progressPercent: total ? Math.round(done.length / total * 100) : null,
      consistencyPercent: dueTotal ? Math.round(doneDue.length / dueTotal * 100) : null,
      due: dueTotal, missed: missed.length,
      unrecorded: due.filter(row => row.outcome === "unrecorded" && row.date < today).length,
      replaced: due.filter(row => row.outcome === "replaced").length },
    distance, duration, effort: { value: effort.length ? round(effort.reduce((a, b) => a + b, 0) / effort.length) : null, measured: effort.length },
    paceSecondsPerKm: paceKm > 0 ? Math.round(paceMinutes * 60 / paceKm) : null,
    paceMeasured: paceRows.length, weeks, scenario,
    nextWorkout: upcoming[0] || null,
    latestCompleted: todayCompleted[0] || measured.sort((a, b) => b.date.localeCompare(a.date))[0] || null,
    achievement: rows.filter(row => row.date <= today && completed(row)).length === 1 ? "Primeiro treino concluído" : total > 0 && done.length === total && today >= weekEnd ? "Semana completa" : null,
    sources: rows.filter(row => row.date >= shiftPanelDate(today, -27) && row.date <= today)
      .map(({ id, source, date, title, outcome, actualDistanceKm, actualDurationMinutes, effort }) =>
        ({ id, source, date, title, outcome, actualDistanceKm, actualDurationMinutes, effort }))
  };
}

export async function loadAthletePerformance(env, user, today = panelToday(), forAI=false) {
  const start = shiftPanelDate(today, -27), end = shiftPanelDate(monday(today), 6);
  const profile = await env.DB.prepare("SELECT training_goal,weekly_availability,assistant_context_consent_at FROM athlete_profiles WHERE user_id=?").bind(user.user_id).first();
  const rows = await performanceRows(env,user,start,end,false,null,forAI);
  const summary = summarizePerformance(rows, today);
  return { ...summary, firstName: String(user.name || "").trim().split(/\s+/)[0] || "Atleta",
    goal: String(profile?.training_goal || "").slice(0, 160),
    availability: (() => { try { return JSON.parse(profile?.weekly_availability || "[]"); } catch { return []; } })(),
    insightAllowed: authorized(env,profile?.assistant_context_consent_at) && enabled(env),
    insightNotes: rows.filter(row => row.date <= today && row.date >= shiftPanelDate(today, -13) && (row.athleteComment || row.coachFeedback))
      .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map(row => ({ date: row.date,
        athleteComment: cleanComment(row.athleteComment, 180), coachFeedback: cleanComment(row.coachFeedback, 180) })) };
}

export async function performanceRows(env,user,start,end,coach=false,athlete=null,forAI=false,includeRest=false){
  const workouts = await env.DB.prepare(`SELECT w.athlete_id AS owner,f.id AS feedbackId,w.id,'workout' AS source,w.workout_date AS date,w.title,w.modality,w.status,
    COALESCE(w.execution_outcome,CASE WHEN w.status='completed' THEN 'completed' WHEN w.status='missed' THEN 'missed' ELSE 'unrecorded' END) AS outcome,
    CASE WHEN w.status='completed' THEN COALESCE(w.recorded_duration_minutes,d.duration_seconds/60.0) END AS actualDurationMinutes,
    CASE WHEN w.status='completed' THEN COALESCE(w.recorded_distance_km,d.distance_meters/1000.0) END AS actualDistanceKm,
    COALESCE(f.execution_effort,f.effort) AS effort,w.duration_minutes AS prescribedDurationMinutes,w.distance_km AS prescribedDistanceKm,
    w.prescription,COALESCE(reply.updated_at,f.created_at,w.created_at) AS updatedAt,t.name AS trainerName,
    f.body AS athleteComment,reply.body AS coachFeedback
    FROM workouts w JOIN users t ON t.id=w.trainer_id
    LEFT JOIN device_activities d ON d.id=(SELECT item.id FROM device_activities item WHERE item.linked_workout_id=w.id AND item.user_id=w.athlete_id ORDER BY item.imported_at DESC,item.id DESC LIMIT 1)
    LEFT JOIN workout_feedback f ON f.id=(SELECT item.id FROM workout_feedback item WHERE item.workout_id=w.id AND item.athlete_id=w.athlete_id ORDER BY COALESCE(item.revision,0) DESC,item.created_at DESC,item.id DESC LIMIT 1)
    LEFT JOIN workout_coach_replies reply ON reply.feedback_id=f.id AND reply.trainer_id=w.trainer_id
    WHERE w.${coach?'trainer_id':'athlete_id'}=? AND (? IS NULL OR w.athlete_id=?) AND w.workout_date BETWEEN ? AND ? AND w.status IN ('released','completed','missed')
      ${forAI ? "AND d.id IS NULL" : ""} AND w.cancelled_at IS NULL AND w.replacement_id IS NULL
      ${includeRest ? "" : "AND lower(trim(w.modality)) NOT IN ('descanso','descanso programado','rest')"}
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')
    ORDER BY w.workout_date,w.created_at,w.id`).bind(user.user_id, athlete, athlete, start, end).all();
  const running = await env.DB.prepare(`SELECT s.athlete_id AS owner,s.id,'running_planner' AS source,s.workout_date AS date,s.title,'Corrida' AS modality,'released' AS status,
    COALESCE(r.outcome,'unrecorded') AS outcome,NULL AS actualDurationMinutes,NULL AS actualDistanceKm,
    r.effort,s.duration_minutes AS prescribedDurationMinutes,NULL AS prescribedDistanceKm,s.blocks_text AS prescription,
    COALESCE(r.updated_at,s.created_at) AS updatedAt,t.name AS trainerName,r.comment AS athleteComment,NULL AS coachFeedback
    FROM running_publication_sessions s JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    JOIN users t ON t.id=s.trainer_id LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    WHERE s.${coach?'trainer_id':'athlete_id'}=? AND (? IS NULL OR s.athlete_id=?) AND s.workout_date BETWEEN ? AND ?
      AND p.version=(SELECT MAX(latest.version) FROM running_publications latest WHERE latest.trainer_id=p.trainer_id AND latest.athlete_id=p.athlete_id AND latest.week_start=p.week_start AND latest.published_at IS NOT NULL)
      AND EXISTS (SELECT 1 FROM trainer_athletes ta WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')
    ORDER BY s.workout_date,s.position,s.id`).bind(user.user_id, athlete, athlete, start, end).all();
  return [...(workouts.results || []), ...(running.results || [])];
}
