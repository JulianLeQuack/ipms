-- Benutzer und Sitzungen (Feature auth, design.md "Datenmodell").
CREATE TABLE users (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email                text        NOT NULL,
  password_hash        text        NOT NULL,
  role                 text        NOT NULL CHECK (role IN ('admin', 'bearbeiter', 'lesen')),
  active               boolean     NOT NULL DEFAULT true,
  must_change_password boolean     NOT NULL DEFAULT true,
  failed_attempts      integer     NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 4),
  locked_until         timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (email);

CREATE TABLE sessions (
  token_hash    bytea       PRIMARY KEY,
  user_id       integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL,
  last_activity timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
