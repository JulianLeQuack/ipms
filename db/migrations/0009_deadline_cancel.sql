-- Fristen stornieren mit Pflichtgrund (REQ-044). Ändert keine bestehenden Daten:
-- neue Spalten sind leer, der Status „cancelled“ kommt nur hinzu.
ALTER TABLE deadlines DROP CONSTRAINT deadlines_status_check;
ALTER TABLE deadlines
  ADD CONSTRAINT deadlines_status_check CHECK (status IN ('open', 'done', 'cancelled'));
ALTER TABLE deadlines
  ADD COLUMN cancelled_date date,
  ADD COLUMN cancelled_by   integer REFERENCES users (id) ON DELETE RESTRICT,
  ADD COLUMN cancel_reason  text CHECK (char_length(cancel_reason) BETWEEN 1 AND 500);
ALTER TABLE deadlines ADD CONSTRAINT deadlines_cancel_check CHECK (
  (status = 'cancelled') =
    (cancelled_date IS NOT NULL AND cancelled_by IS NOT NULL AND cancel_reason IS NOT NULL)
);
-- Eine stornierte Jahresgebühr gibt das Gebührenjahr frei (REQ-044, 8; REQ-041, 5).
DROP INDEX deadlines_fee_year_uq;
CREATE UNIQUE INDEX deadlines_fee_year_uq ON deadlines (case_id, fee_year)
  WHERE kind = 'annual_fee' AND status <> 'cancelled';
