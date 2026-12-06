INSERT INTO notifications
  (id,recipient_user_id,actor_user_id,type,title,body,resource_type,resource_id,context_date,created_at)
SELECT lower(hex(randomblob(16))),p.athlete_id,p.trainer_id,'workout_published',
  'Treinos da semana disponíveis',
  t.name || ' publicou ' || session_count.count ||
    CASE WHEN session_count.count=1 THEN ' treino de corrida' ELSE ' treinos de corrida' END ||
    ' para a semana de ' || substr(p.week_start,9,2) || '/' || substr(p.week_start,6,2) || '/' || substr(p.week_start,1,4) ||
    '. Abra o calendário para consultar e registrar suas sessões.',
  'workout',first_session.id,first_session.workout_date,p.published_at
FROM running_publications p
JOIN users t ON t.id=p.trainer_id
JOIN running_publication_sessions first_session ON first_session.id=(
  SELECT s.id FROM running_publication_sessions s
  WHERE s.publication_id=p.id AND s.trainer_id=p.trainer_id AND s.athlete_id=p.athlete_id
  ORDER BY s.workout_date,s.position LIMIT 1
)
JOIN (
  SELECT publication_id,COUNT(*) AS count
  FROM running_publication_sessions
  GROUP BY publication_id
) session_count ON session_count.publication_id=p.id
WHERE p.published_at IS NOT NULL
  AND p.week_start >= date('now','-6 days')
  AND p.version=(
    SELECT MAX(latest.version) FROM running_publications latest
    WHERE latest.trainer_id=p.trainer_id AND latest.athlete_id=p.athlete_id
      AND latest.week_start=p.week_start AND latest.published_at IS NOT NULL
  )
  AND NOT EXISTS (
    SELECT 1 FROM notifications n
    WHERE n.recipient_user_id=p.athlete_id AND n.type='workout_published'
      AND n.resource_id=first_session.id
  );
