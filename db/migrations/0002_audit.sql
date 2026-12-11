-- Audit-Log (Feature audit, design.md "Datenmodell", ADR 0005). Einträge sind unveränderlich.
CREATE TABLE audit_log (
  id           bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- Speicherreihenfolge
  occurred_at  timestamptz NOT NULL,                     -- von der Anwendung (now)
  actor_id     integer     REFERENCES users (id),        -- NULL: System, unbekannte E-Mail
  actor_label  text        NOT NULL CHECK (char_length(actor_label) BETWEEN 1 AND 254),
  action       text        NOT NULL CHECK (action IN ('created', 'updated', 'deleted',
                 'password_changed', 'login_succeeded', 'login_failed', 'account_locked', 'logout')),
  object_type  text        NOT NULL CHECK (object_type ~ '^[a-z][a-z_]{0,39}$'),
  object_id    integer,
  object_label text,
  parent_type  text        CHECK (parent_type ~ '^[a-z][a-z_]{0,39}$'),
  parent_id    integer,
  changes      jsonb       NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(changes) = 'array'),
  CHECK ((parent_type IS NULL) = (parent_id IS NULL)),
  CHECK (object_type NOT IN ('login', 'user') OR parent_type IS NULL)
);
CREATE INDEX audit_log_time_idx   ON audit_log (occurred_at, id);
CREATE INDEX audit_log_object_idx ON audit_log (object_type, object_id, occurred_at, id);
CREATE INDEX audit_log_parent_idx ON audit_log (parent_type, parent_id, occurred_at, id)
  WHERE parent_type IS NOT NULL;
CREATE INDEX audit_log_actor_idx  ON audit_log (actor_id);

CREATE FUNCTION audit_log_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_log ist unveränderlich (%)', TG_OP USING ERRCODE = 'IP011';
END;
$$;
CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION audit_log_immutable();
