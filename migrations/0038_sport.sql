-- Homologação isolada. Nenhuma concessão ou crédito retroativo na migração.
CREATE TABLE sport_profiles(
 owner TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 handle TEXT UNIQUE COLLATE NOCASE, bio TEXT DEFAULT '', city TEXT DEFAULT '', sport TEXT DEFAULT '',
 policy TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(policy)),
 favorites TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(favorites) AND json_array_length(favorites)<=3),
 alerts INTEGER DEFAULT 1, listed INTEGER DEFAULT 0, private INTEGER DEFAULT 1,
 revision INTEGER DEFAULT 0
);
CREATE TABLE sport_edges(
 actor TEXT REFERENCES users(id) ON DELETE CASCADE, target TEXT REFERENCES users(id) ON DELETE CASCADE,
 state TEXT NOT NULL CHECK(state IN ('pending','following','blocked')),
 PRIMARY KEY(actor,target),CHECK(actor<>target)
);
CREATE INDEX sport_in ON sport_edges(target,state);
CREATE TABLE sport_events(
 id TEXT PRIMARY KEY, owner TEXT REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL,
 actor TEXT REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK(kind IN ('like','comment','cheer')),
 body TEXT CHECK(length(body)<=500), created TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX sport_once ON sport_events(owner,item,actor,kind) WHERE kind!='comment';
CREATE INDEX sport_thread ON sport_events(owner,item,created);
CREATE TABLE sport_reports(
 actor TEXT REFERENCES users(id) ON DELETE CASCADE, owner TEXT REFERENCES users(id) ON DELETE CASCADE,
 item TEXT, reason TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(actor,owner,item)
);
CREATE TABLE sport_inbox(
 id TEXT PRIMARY KEY, recipient TEXT REFERENCES users(id) ON DELETE CASCADE, actor TEXT REFERENCES users(id) ON DELETE CASCADE,
 kind TEXT, item TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP, seen INTEGER DEFAULT 0,
 UNIQUE(recipient,actor,kind,item)
);
CREATE INDEX sport_bell ON sport_inbox(recipient,seen,created);
CREATE TABLE sport_review(
 owner TEXT REFERENCES users(id) ON DELETE CASCADE, item TEXT, decision TEXT CHECK(decision IN ('separate','duplicate')), PRIMARY KEY(owner,item)
);
CREATE TABLE sport_awards(
 owner TEXT REFERENCES users(id) ON DELETE CASCADE, day TEXT, kind TEXT CHECK(kind IN ('goal','challenge','monthly','cycle')), evidence TEXT NOT NULL, PRIMARY KEY(owner,day,kind)
);
CREATE TABLE sport_progress(
 owner TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, credits TEXT NOT NULL, badges TEXT NOT NULL, version INTEGER, updated TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE sport_ledger(
 id INTEGER PRIMARY KEY, owner TEXT REFERENCES users(id) ON DELETE CASCADE, event TEXT, source TEXT, points INTEGER, version INTEGER, created TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX sport_history ON sport_ledger(owner,id);
CREATE TRIGGER sport_initial AFTER INSERT ON sport_progress BEGIN
 INSERT INTO sport_ledger(owner,event,source,points,version) SELECT NEW.owner,key,json_extract(value,'$.source'),json_extract(value,'$.points'),NEW.version FROM json_each(NEW.credits);
END;
CREATE TRIGGER sport_diff AFTER UPDATE OF credits ON sport_progress BEGIN
 INSERT INTO sport_ledger(owner,event,source,points,version)
 SELECT OLD.owner,a.key,json_extract(a.value,'$.source'),-json_extract(a.value,'$.points'),OLD.version FROM json_each(OLD.credits) a
 WHERE NOT EXISTS(SELECT 1 FROM json_each(NEW.credits) b WHERE b.key=a.key AND b.value=a.value);
 INSERT INTO sport_ledger(owner,event,source,points,version)
 SELECT NEW.owner,a.key,json_extract(a.value,'$.source'),json_extract(a.value,'$.points'),NEW.version FROM json_each(NEW.credits) a
 WHERE NOT EXISTS(SELECT 1 FROM json_each(OLD.credits) b WHERE b.key=a.key AND b.value=a.value);
END;
CREATE TABLE sport_retired(handle TEXT PRIMARY KEY COLLATE NOCASE);
CREATE TRIGGER sport_claim BEFORE INSERT ON sport_profiles WHEN NEW.handle IS NOT NULL AND EXISTS(SELECT 1 FROM sport_retired WHERE handle=NEW.handle) BEGIN SELECT RAISE(ABORT,'reserved'); END;
CREATE TRIGGER sport_rename AFTER UPDATE OF handle ON sport_profiles WHEN OLD.handle IS NOT NULL AND OLD.handle IS NOT NEW.handle BEGIN INSERT OR IGNORE INTO sport_retired VALUES(OLD.handle); END;
CREATE TRIGGER sport_release AFTER DELETE ON sport_profiles WHEN OLD.handle IS NOT NULL BEGIN INSERT OR IGNORE INTO sport_retired VALUES(OLD.handle); END;