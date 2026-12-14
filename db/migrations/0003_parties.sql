-- Beteiligte (Feature parties, design.md). Verknüpfung mit Akten kommt mit dem Feature cases.
CREATE TABLE parties (
  id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name    text    NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  kind    text    NOT NULL CHECK (kind IN ('person', 'organisation')),
  address text    CHECK (address IS NULL OR char_length(address) BETWEEN 1 AND 500),
  country char(2) NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
  email   text    CHECK (email IS NULL OR char_length(email) BETWEEN 3 AND 254)
);
CREATE INDEX parties_name_idx ON parties (lower(name), id);
