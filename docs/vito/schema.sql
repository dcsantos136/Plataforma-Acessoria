-- Exclusivo do VITO_DB. Não executar no banco de usuários.
CREATE TABLE IF NOT EXISTS counters(day TEXT NOT NULL, k TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,k));
CREATE TABLE IF NOT EXISTS ephemeral(k TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 1, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS ttl ON ephemeral(expires);
CREATE TABLE IF NOT EXISTS audience (
 scope TEXT NOT NULL, day TEXT NOT NULL, visitor TEXT NOT NULL, event TEXT NOT NULL,
 channel TEXT NOT NULL, first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL,
 PRIMARY KEY(scope,day,visitor,event)
);
CREATE INDEX IF NOT EXISTS audience_visitor ON audience(scope,visitor);
CREATE INDEX IF NOT EXISTS audience_age ON audience(day);
