-- Schutzrechtsakten (Feature cases, REQ-030, 031). Beteiligte und Familien folgen in Teil 2 und 3.
CREATE TABLE cases (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  internal_number text    NOT NULL UNIQUE CHECK (internal_number ~ '^[0-9]{4}-[0-9]{4,}$'),
  type            text    NOT NULL CHECK (type IN ('patent', 'trademark', 'utility_model', 'design')),
  title           text    NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  country         char(2) NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  status          text    NOT NULL CHECK (status IN
                    ('in_preparation', 'filed', 'granted', 'rejected', 'withdrawn', 'lapsed')),
  status_date     date    NOT NULL,
  official_number text    CHECK (official_number IS NULL OR char_length(official_number) BETWEEN 1 AND 100),
  filing_date     date,
  publication_date date,
  grant_date      date,
  CHECK (publication_date IS NULL OR filing_date IS NULL OR publication_date >= filing_date)
);
-- Amtliches Aktenzeichen je Land höchstens einmal (REQ-030, 4); auch bei gleichzeitigem Speichern.
CREATE UNIQUE INDEX cases_official_number_uq ON cases (country, official_number)
  WHERE official_number IS NOT NULL;
CREATE INDEX cases_internal_number_idx ON cases (internal_number DESC);

-- Laufende Nummer je Jahr für die interne Nummer (JJJJ-NNNN).
CREATE TABLE case_counters (
  year        integer PRIMARY KEY CHECK (year BETWEEN 1000 AND 9999),
  last_number integer NOT NULL CHECK (last_number >= 1)
);
