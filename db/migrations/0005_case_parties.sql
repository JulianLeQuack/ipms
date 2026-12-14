-- Beteiligte an Akten (REQ-032). Der Beteiligte lässt sich nicht löschen, solange er verknüpft ist (REQ-023).
CREATE TABLE case_parties (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id  integer NOT NULL REFERENCES cases (id) ON DELETE RESTRICT,
  party_id integer NOT NULL REFERENCES parties (id) ON DELETE RESTRICT,
  role     text    NOT NULL CHECK (role IN ('applicant', 'inventor', 'agent', 'client')),
  UNIQUE (case_id, party_id, role)
);
CREATE INDEX case_parties_party_idx ON case_parties (party_id);
