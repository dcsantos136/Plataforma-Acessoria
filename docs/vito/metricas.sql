-- D1 > vetra-vito-public-preview > Console. Datas UTC.
-- Produção. A reserva diária é compartilhada com a prévia.
WITH ambiente AS (
 SELECT day, CASE WHEN k='reserved' THEN k ELSE substr(k,6) END AS k,n
 FROM counters WHERE k LIKE 'prod:%' OR k='reserved'
), daily AS (
 SELECT day,
 SUM(iif(k='conversations',n,0)) conversas,
 SUM(iif(k='messages',n,0)) mensagens,
 SUM(iif(k='unanswered',n,0)) sem_resposta,
 SUM(iif(k='topic:limite',n,0)) recusas,
 SUM(iif(k='ms',n,0)) tempo,
 SUM(iif(k='event:sim',n,0)) positivas,
 SUM(iif(k='event:nao',n,0)) negativas,
 SUM(iif(k IN ('event:cadastro','event:inicio'),n,0)) cliques_cadastro,
 SUM(iif(k='input',n,0)) entrada,
 SUM(iif(k='output',n,0)) saida,
 SUM(iif(k='reserved',n,0)) reservado,
 SUM(iif(k='cache',n,0)) cache,
 SUM(iif(k='local',n,0)) local,
 SUM(iif(k='mistral',n,0)) mistral,
 SUM(iif(k='quota',n,0)) bloqueios,
 SUM(iif(k='failed',n,0)) falhas,
 SUM(iif(k='unmetered',n,0)) sem_medicao
 FROM ambiente GROUP BY day
)
SELECT day,conversas,mensagens,sem_resposta,recusas,round(1.0*tempo/nullif(mensagens,0)) media_ms,
 positivas,negativas,round(100.0*positivas/nullif(positivas+negativas,0),2) satisfacao_pct,
 cliques_cadastro,entrada,saida,cache,local,mistral,bloqueios,falhas,sem_medicao,
 round((entrada*0.031876+saida*0.050488)/100,3) franquia_estimada_pct,
 reservado/100.0 franquia_reservada_pct
FROM daily ORDER BY day DESC;
SELECT day,substr(k,12) assunto,n FROM counters WHERE k LIKE 'prod:topic:%' ORDER BY day DESC,n DESC;
