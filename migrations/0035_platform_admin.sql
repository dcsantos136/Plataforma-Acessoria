-- A concessão é feita separadamente para uma conta com e-mail confirmado.
CREATE TABLE IF NOT EXISTS platform_admin (
 slot INTEGER PRIMARY KEY CHECK(slot=1),
 user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
);
