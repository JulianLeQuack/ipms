-- Dokumente pro Akte (REQ-050 bis 052). Die Datei liegt im Dateisystem unter storage_key.
CREATE TABLE documents (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id       integer NOT NULL REFERENCES cases (id) ON DELETE RESTRICT,
  title         text    NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  category      text    NOT NULL CHECK (category IN ('filing', 'official_notice', 'correspondence', 'other')),
  original_name text    NOT NULL CHECK (char_length(original_name) BETWEEN 1 AND 200),
  content_type  text    NOT NULL,
  size_bytes    integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 26214400),
  storage_key   uuid    NOT NULL UNIQUE,
  uploaded_by   integer NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  uploaded_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX documents_case_idx ON documents (case_id, uploaded_at DESC, id DESC);
