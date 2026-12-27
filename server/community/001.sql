CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE reports (
 id INTEGER PRIMARY KEY AUTOINCREMENT, status TEXT NOT NULL, category TEXT NOT NULL,
 created INTEGER NOT NULL, reviewed INTEGER, withdrawn INTEGER, expires INTEGER NOT NULL,
 revision INTEGER DEFAULT 0 NOT NULL, receipt TEXT UNIQUE NOT NULL,
 request TEXT UNIQUE NOT NULL, payload TEXT NOT NULL, incident TEXT NOT NULL,
 details BLOB, supported INTEGER NOT NULL
);
CREATE INDEX queue ON reports(status,category,id);
CREATE INDEX expiry ON reports(expires);
CREATE INDEX incidents ON reports(incident,status);
CREATE TABLE identifiers (
 id INTEGER PRIMARY KEY, type TEXT NOT NULL, lookup TEXT NOT NULL, label TEXT NOT NULL,
 private BLOB NOT NULL, UNIQUE(type,lookup)
);
CREATE TABLE links (
 report INTEGER REFERENCES reports ON DELETE CASCADE, identifier INTEGER REFERENCES identifiers,
 role TEXT NOT NULL, decision TEXT NOT NULL DEFAULT 'pending', PRIMARY KEY(report,identifier)
);
CREATE INDEX matching ON links(identifier,decision,report);
CREATE TABLE evidence (
 object TEXT PRIMARY KEY, report INTEGER REFERENCES reports ON DELETE CASCADE,
 data BLOB NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX attachments ON evidence(report);
CREATE INDEX purge ON evidence(expires);
CREATE TABLE disputes (
 id INTEGER PRIMARY KEY AUTOINCREMENT, identifier INTEGER REFERENCES identifiers,
 request TEXT UNIQUE NOT NULL, payload TEXT NOT NULL, details BLOB NOT NULL,
 created INTEGER NOT NULL, resolved INTEGER, expires INTEGER NOT NULL
);
CREATE INDEX corrections ON disputes(resolved,id);
CREATE INDEX dispute_expiry ON disputes(expires);
CREATE TABLE events (
 id INTEGER PRIMARY KEY, report INTEGER REFERENCES reports ON DELETE CASCADE,
 dispute INTEGER REFERENCES disputes ON DELETE CASCADE, created INTEGER NOT NULL,
 action TEXT NOT NULL, reason BLOB
);
CREATE INDEX history ON events(report,dispute);
PRAGMA user_version=1;
