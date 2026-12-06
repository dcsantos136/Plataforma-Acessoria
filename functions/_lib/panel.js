const saoPauloDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
});

export const panelToday = (now = new Date()) => saoPauloDate.format(now);
const midnight = date => new Date(date + "T00:00:00Z");

export function shiftPanelDate(date, days) {
  const day = midnight(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function validDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(midnight(date).getTime()) && shiftPanelDate(date, 0) === date;
}

export function panelPeriods(params, today = panelToday()) {
  const day = midnight(today).getUTCDay();
  const thisMonday = shiftPanelDate(today, -((day + 6) % 7));
  const yesterday = shiftPanelDate(today, -1);
  const weekStart = params.get("week") ?? thisMonday;
  const historyEnd = params.get("end") ?? yesterday;
  const routineStart = params.get("routineDate") ?? today;
  if (!validDate(weekStart) || midnight(weekStart).getUTCDay() !== 1 ||
      !validDate(routineStart) || routineStart < "1900-01-01" || routineStart > "2100-12-21" ||
      !validDate(historyEnd) || historyEnd > yesterday ||
      weekStart < "1900-01-01" || weekStart > "2100-12-27" || historyEnd < "1900-01-07") return null;
  return {
    week: { start: weekStart, end: shiftPanelDate(weekStart, 6), current: thisMonday },
    routine: { start: routineStart, end: shiftPanelDate(routineStart, 6), current: today },
    history: { start: shiftPanelDate(historyEnd, -6), end: historyEnd, current: yesterday },
  };
}

const workoutFields = `w.id,w.athlete_id,w.workout_date,w.modality,w.title,w.prescription,w.status,w.execution_outcome,
  athlete.name AS athlete_name,trainer.name AS trainer_name`;
const workoutUsers = "JOIN users athlete ON athlete.id=w.athlete_id JOIN users trainer ON trainer.id=w.trainer_id";
const activeRoster = `EXISTS (SELECT 1 FROM trainer_athletes ta
  WHERE ta.trainer_id=w.trainer_id AND ta.athlete_id=w.athlete_id AND ta.status='active')`;

export function panelWorkouts(db, user, period, { history = false, athleteId = null, next = false } = {}) {
  const trainer = user.role === "treinador(a)";
  const scope = trainer ? `w.trainer_id=? AND ${activeRoster}` : "w.athlete_id=?";
  const status = history ? "w.status='completed'" : next ? "w.status='released'" :
    trainer ? "1=1" : "w.status IN ('released','completed','missed')";
  const measures = history ? `COALESCE(w.recorded_duration_minutes,ROUND(activity.duration_seconds / 60.0,1)) AS duration_minutes,
    COALESCE(w.recorded_distance_km,ROUND(activity.distance_meters / 1000.0,3)) AS distance_km` :
    "w.duration_minutes,w.distance_km";
  const source = history ? `LEFT JOIN device_activities activity ON activity.id=(
    SELECT d.id FROM device_activities d WHERE d.linked_workout_id=w.id AND d.user_id=w.athlete_id
    ORDER BY d.imported_at DESC,d.id DESC LIMIT 1)` : "";
  const values = [user.user_id, period.start];
  if (!next) values.push(period.end);
  if (athleteId) values.push(athleteId);
  return db.prepare(`SELECT ${workoutFields},${measures} FROM workouts w ${workoutUsers} ${source}
    WHERE ${scope} AND w.cancelled_at IS NULL AND ${status} AND w.workout_date>=? ${next ? "" : "AND w.workout_date<=?"}
    ${athleteId ? "AND w.athlete_id=?" : ""}
    ORDER BY w.workout_date ${history ? "DESC" : "ASC"},athlete.name COLLATE NOCASE,w.created_at,w.id
    ${next ? "LIMIT 1" : ""}`).bind(...values);
}

export function panelRunningWorkouts(db, user, period) {
  return db.prepare(`SELECT s.id,s.athlete_id,s.workout_date,'Corrida' AS modality,s.title,
      s.blocks_text AS prescription,s.duration_minutes,NULL AS distance_km,
      CASE WHEN r.outcome='completed' THEN 'completed' WHEN r.outcome='missed' THEN 'missed' ELSE 'released' END AS status,
      r.outcome AS execution_outcome,t.name AS trainer_name,NULL AS cancelled_at,NULL AS replacement_id,
      'running_planner' AS source,p.version AS publication_version
    FROM running_publication_sessions s
    JOIN running_publications p ON p.id=s.publication_id AND p.published_at IS NOT NULL
    JOIN users t ON t.id=s.trainer_id
    LEFT JOIN running_session_reports r ON r.session_id=s.id AND r.athlete_id=s.athlete_id
    WHERE s.athlete_id=? AND s.workout_date>=? AND s.workout_date<=?
      AND p.version=(SELECT MAX(latest.version) FROM running_publications latest
        WHERE latest.trainer_id=p.trainer_id AND latest.athlete_id=p.athlete_id
          AND latest.week_start=p.week_start AND latest.published_at IS NOT NULL)
      AND EXISTS (SELECT 1 FROM trainer_athletes ta
        WHERE ta.trainer_id=s.trainer_id AND ta.athlete_id=s.athlete_id AND ta.status='active')
    ORDER BY s.workout_date,t.name COLLATE NOCASE,s.position`).bind(user.user_id,period.start,period.end);
}

export function summarizeExecutions(rows) {
  const sum = (key, decimals) => {
    const measured = rows.filter(row => Number.isFinite(row[key]));
    return {
      total: measured.length ? Number(measured.reduce((total, row) => total + row[key], 0).toFixed(decimals)) : null,
      measured: measured.length,
    };
  };
  return { completed: rows.filter(row => row.execution_outcome !== 'partial').length, duration: sum("duration_minutes", 1), distance: sum("distance_km", 3) };
}
