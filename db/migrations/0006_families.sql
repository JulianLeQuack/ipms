-- Familien von Akten (REQ-033): eine Akte gehört höchstens einer Familie an.
CREATE TABLE families (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);
ALTER TABLE cases ADD COLUMN family_id integer REFERENCES families (id) ON DELETE RESTRICT;
CREATE INDEX cases_family_idx ON cases (family_id) WHERE family_id IS NOT NULL;
