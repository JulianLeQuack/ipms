-- Fristen und Jahresgebühren (REQ-040, 041). Daten ohne Uhrzeit (Art. 13).
CREATE TABLE deadlines (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  case_id     integer NOT NULL REFERENCES cases (id) ON DELETE RESTRICT,
  kind        text    NOT NULL CHECK (kind IN ('response', 'payment', 'annual_fee', 'other')),
  due_date    date    NOT NULL,
  description text    NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  status      text    NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  done_date   date,
  done_by     integer REFERENCES users (id) ON DELETE RESTRICT,
  fee_year    integer CHECK (fee_year BETWEEN 1 AND 99),
  amount      numeric(12, 2) CHECK (amount >= 0),
  currency    char(3) CHECK (currency ~ '^[A-Z]{3}$'),
  CHECK (
    CASE WHEN kind = 'annual_fee'
      THEN fee_year IS NOT NULL AND amount IS NOT NULL AND currency IS NOT NULL
      ELSE fee_year IS NULL AND amount IS NULL AND currency IS NULL
    END
  ),
  CHECK ((status = 'done') = (done_date IS NOT NULL AND done_by IS NOT NULL))
);
-- Gebührenjahr je Akte höchstens einmal (REQ-041, 5); auch bei gleichzeitigem Speichern.
CREATE UNIQUE INDEX deadlines_fee_year_uq ON deadlines (case_id, fee_year) WHERE kind = 'annual_fee';
CREATE INDEX deadlines_case_idx ON deadlines (case_id, due_date);
