# Design: Audit-Log

Umsetzt: REQ-010, REQ-011, REQ-012, REQ-013, REQ-102, REQ-103, REQ-104

Entscheidungen: ADR 0002 (Datenbankzugriff mit `pg`), ADR 0003 (Login und Sitzungen), **ADR 0005 (Audit-Log unveränderlich, Eintrag in der Transaktion der Änderung)**.

## Ansatz
- **Eine Tabelle `audit_log`** (Migration `db/migrations/0002_audit.sql`). Ein Statement-Trigger lehnt `UPDATE`, `DELETE` und `TRUNCATE` ab (REQ-011, 2); die Anwendung enthält keinen Code, der Einträge ändert oder löscht (REQ-011, 1).
- **Schreiben in `src/lib/audit/record.ts`:** `recordAudit(client, eintrag, now)` fügt genau eine Zeile ein, mit dem Client des Aufrufers, also in dessen Transaktion. `recordChange(client, …, now)` berechnet aus Zustand vorher/nachher die Aktion und die Felder und ruft `recordAudit`; ändert sich kein Wert, schreibt sie nichts (REQ-010, 6). Ein Fehler beim Einfügen bricht die Transaktion des Aufrufers ab (REQ-010, 2).
- **Lesen in `src/lib/audit/read.ts`:** `listAuditEntries` (Gesamtprotokoll, nur Admin, Filter, Keyset-Paginierung) und `readObjectHistory` (Historie eines Fachdaten-Objekts, für spätere Features). Zeitformat und Tagesgrenzen rechnet PostgreSQL in `Europe/Berlin` (eine Zeitzonenquelle für Anzeige und Filter).
- **Filterprüfung in `src/lib/audit/filter.ts`** (rein): Datum `TT.MM.JJJJ`, Benutzer-ID, Objekttyp, Seitenmarke.
- **Anbindung bestehender Vorgänge:**
  - `src/lib/auth/login.ts`: jeder Anmeldeversuch schreibt in einer Transaktion: Erfolg, Fehlversuch, ggf. Sperre. Auch unbekannte E-Mail, deaktiviertes Konto und leere Eingaben, die heute vor der Transaktion enden, laufen jetzt durch eine Transaktion mit Eintrag.
  - `src/lib/auth/session.ts`: neue Funktion `logout` (Sitzung löschen, dann Eintrag "Abmeldung"; Fehler beim Eintrag nur ins Betriebsprotokoll). `endSession` bleibt für das Ersetzen der alten Sitzung bei der Anmeldung und schreibt keinen Eintrag.
  - `src/lib/auth/users.ts`: `createUser`, `changeRole`, `deactivateUser`, `changeInitialPassword` schreiben in ihrer Transaktion.
  - `src/lib/startup.ts`: der erste Admin wird mit Benutzer "System" protokolliert, in der Start-Transaktion.
- **Oberfläche:** Seite `/protokoll` (`src/app/(geschuetzt)/protokoll/page.tsx`, Server Component, `requireRole(ROLLEN_ADMIN)`), Filter als `GET`-Formular, Tabelle als gemeinsame Server Component `src/app/_audit/eintraege-tabelle.tsx` (auch für die späteren Historien-Ansichten). Link "Protokoll" im Kopf für Admins. Keine Server Action, keine Route.
- **Beispielobjekt für REQ-010 und REQ-104:** nur in Tests. `tests/support/audit-beispiel.ts` legt in der Testdatenbank der jeweiligen Datei die Tabellen `beispiel` und `beispiel_kind` an und enthält Anlegen/Ändern/Löschen nach den Regeln aus ADR 0005. Nicht in `db/migrations`, nicht in `src`.

### Entscheidungen
- **Zeitpunkt:** die Anwendung übergibt `now` (wie überall seit ADR 0003); dieselbe Zeit wie die Änderung selbst (z. B. `locked_until`). Nie aus Formularwerten (REQ-011, 3).
- **"Später gespeichert"** (REQ-012, 1) ist die fortlaufende `id`. Sortierung immer `occurred_at DESC, id DESC`.
- **Seiten:** Keyset statt Seitenzahl. Die Seitenmarke `nach` ist die `id` des letzten gezeigten Eintrags; die Abfrage vergleicht `(occurred_at, id)` mit diesem Eintrag. Weil Einträge unveränderlich sind, verschiebt sich die Position nicht: Neue Einträge führen weder zu Doppelten noch zu Lücken (REQ-012, 15). Navigation: "Ältere Einträge" und "Zu den neuesten Einträgen"; zurück blättern über den Browser (REQ-012, Annahme).
- **Werte als Anzeigetext:** Felder werden mit deutscher Bezeichnung (`"Rolle"`), Werte als Text gespeichert, wie sie angezeigt werden (`"Admin"`, `"aktiv"`, später Datum `TT.MM.JJJJ`). So zeigt das Protokoll dauerhaft, was zum Zeitpunkt galt, und es entsteht keine Formatierungslogik je Objekttyp im Audit-Modul.
- **Rollen** werden mit ihrem Titel protokolliert (`Admin`, `Bearbeiter`, `Lesen`, wie in der Benutzerverwaltung). Konstante `ROLLEN_TITEL` wandert nach `src/lib/auth/roles.ts`; `benutzer/forms.tsx` nutzt sie.
- **Rollenwechsel auf dieselbe Rolle** und erneutes Deaktivieren eines deaktivierten Kontos ändern nichts und schreiben keinen Eintrag (REQ-102, 12).
- **Benutzer eines Anmeldeereignisses:** Erfolg, Sperre, Abmeldung: das Konto. Fehlversuch: `actor_id` = Konto, falls die E-Mail einem Konto gehört, sonst leer; Anzeige immer die eingegebene E-Mail bzw. "ungültige Eingabe" (REQ-013, 2; REQ-103, 4).
- **Fehlende, nicht als Text übermittelte oder leere Eingaben:** `login` nimmt `unknown` entgegen und behandelt Nicht-Strings wie `""`; die Action reicht die Formularwerte unverändert durch. Leere E-Mail oder leeres Passwort: keine Kontoabfrage und kein gezählter Fehlversuch, aber **eine scrypt-Prüfung gegen den Dummy-Hash** (`verifyDummy`) und ein Eintrag "Anmeldung fehlgeschlagen" ohne Konto. Damit kostet jeder Versuch, der eine Zeile schreibt, eine scrypt-Prüfung (Rate begrenzt), und die Antwortzeit entspricht den übrigen Fehlschlägen.
- **Abmeldung in zwei Schritten** (Sitzung löschen, dann Eintrag), nicht in einer Transaktion: REQ-103, 7 verlangt, dass die Abmeldung auch ohne Eintrag gelingt. Ein Eintrag entsteht nur, wenn wirklich eine Sitzung gelöscht wurde (REQ-103, 9).
- **Übergeordnetes Objekt:** eine Spalte `parent_type`/`parent_id`. Einträge mit `parent = (akte, 7)` erscheinen in der Historie der Akte 7 (REQ-104, 8). Stammdaten eines Beteiligten haben keinen Parent (REQ-104, 9).

### Codestruktur
```
db/migrations/0002_audit.sql
src/lib/audit/record.ts            Typen, AKTION_TITEL, OBJEKTTYP_TITEL, recordAudit, recordChange,
                                   diffFields, loginAttemptLabel, AuditWriteError
src/lib/audit/filter.ts            parseGermanDate, parseProtokollFilter, parseCursor (rein)
src/lib/audit/read.ts              listAuditEntries, readObjectHistory
src/lib/audit/messages.ts          MELDUNG_AUDIT (Deutsch)
src/lib/auth/roles.ts              + ROLLEN_TITEL
src/lib/auth/login.ts              + Einträge (geändert)
src/lib/auth/session.ts            + logout (neu)
src/lib/auth/users.ts              + Einträge, optionaler Parameter now (geändert)
src/lib/startup.ts                 + Eintrag erster Admin (geändert)
src/app/anmeldung/actions.ts       AuditWriteError → Meldung "derzeit nicht möglich" (geändert)
src/app/_auth/abmelden.ts          logout statt endSession (geändert)
src/app/(geschuetzt)/layout.tsx    Link "Protokoll" für Admins (geändert)
src/app/(geschuetzt)/benutzer/forms.tsx  ROLLEN_TITEL aus lib (geändert)
src/app/(geschuetzt)/protokoll/page.tsx  Gesamtprotokoll (neu)
src/app/_audit/eintraege-tabelle.tsx     Tabelle der Einträge (neu, Server Component)
```

## Schnittstellen und Verträge

### Typen und Konstanten (`src/lib/audit/record.ts`)
```ts
type AuditAction = "created" | "updated" | "deleted" | "password_changed"
  | "login_succeeded" | "login_failed" | "account_locked" | "logout";
const AKTION_TITEL: Record<AuditAction, string> = {
  created: "angelegt", updated: "geändert", deleted: "gelöscht",
  password_changed: "Passwort geändert", login_succeeded: "Anmeldung erfolgreich",
  login_failed: "Anmeldung fehlgeschlagen", account_locked: "Konto gesperrt", logout: "Abmeldung",
};
// Objekttypen, die das Gesamtprotokoll im aktuellen Stand kennt (REQ-012, Annahme).
// Fachdaten-Features ergänzen ihren Typ hier.
const OBJEKTTYP_TITEL: Record<string, string> = { login: "Anmeldung", user: "Benutzer" };
const SYSTEMTYPEN = ["login", "user"] as const;   // nie in einer Historie (REQ-102, 11; REQ-103, 8)

type AuditValue = string | null;                   // Anzeigetext; null = leer
type AuditRecord = Readonly<Record<string, AuditValue>>;  // Feldbezeichnung → Wert
type Change = { feld: string; alt?: AuditValue; neu?: AuditValue };
// created: nur neu · deleted: nur alt · updated: alt und neu

type AuditActor = { id: number | null; label: string };
function actorFromUser(u: { id: number; email: string }): AuditActor;   // label = E-Mail
const SYSTEM_ACTOR: AuditActor = { id: null, label: "System" };
function loginAttemptLabel(eingabe: string): string;
// isValidEmail(eingabe) ? normalizeEmail(eingabe) : "ungültige Eingabe"   (REQ-103, 4)

type ObjectRef = { type: string; id: number };     // type: ^[a-z][a-z_]{0,39}$
```

### Schreiben
```ts
function recordAudit(client: ClientBase, eintrag: {
  actor: AuditActor;
  action: AuditAction;
  objectType: string;
  objectId: number | null;
  objectLabel: string | null;
  parent?: ObjectRef;
  changes: readonly Change[];
}, now: Date): Promise<void>;

function recordChange(client: ClientBase, eingabe: {
  actor: AuditActor;
  object: ObjectRef;
  objectLabel: string;
  parent?: ObjectRef;
  before: AuditRecord | null;     // null = angelegt
  after: AuditRecord | null;      // null = gelöscht
}, now: Date): Promise<boolean>;  // false: nichts geändert, kein Eintrag

function diffFields(before: AuditRecord, after: AuditRecord): Change[];  // rein
```
- `recordAudit` prüft vor dem Einfügen: Objekttyp-Muster, kein `parent` bei Systemtypen, Feldnamen nicht verboten (siehe unten). Verstöße sind Programmierfehler: `Error` mit Feldname, ohne Werte; die Transaktion scheitert.
- Fehler beim `INSERT`: zuerst `classifyDatabaseError`; Verbindungsfehler bleiben `DatabaseUnavailableError`, alles andere wird zu `AuditWriteError`. `AuditWriteError` hat eine feste Meldung und trägt nur `action`, `objectType` und den SQLSTATE (`code`), **nicht** den ursprünglichen Fehler als `cause`: `pg`-Fehler enthalten in `detail` die abgelehnte Zeile mit allen Werten (z. B. eingegebene E-Mail, Fachdatenwerte). Protokolliert wird "Protokolleintrag konnte nicht gespeichert werden: Aktion …, Objekttyp …, Fehlercode …" ohne Werte.
- `recordChange`: `before = null` → `created`, alle Felder von `after` als `neu`; `after = null` → `deleted`, alle Felder von `before` als `alt`; beide gesetzt → `updated` mit `diffFields`; leer → `false`, kein Eintrag. Beide `null` → `Error`.
- `diffFields`: Felder in der Reihenfolge von `after`, danach nur in `before` vorhandene; geändert heißt `before[f] !== after[f]` (fehlendes Feld zählt als `null`).
- **Verbotene Feldnamen** (REQ-010, 9; REQ-102, 6): Die Bezeichnung wird klein geschrieben und von Leerzeichen, `-` und `_` befreit. Verboten, wenn sie `passwort`, `kennwort` oder `password` enthält, auf `token` endet oder `sitzungskennung`, `sitzungsid`, `sessionid` enthält → `Error`. Bewusst eng: Fachbegriffe wie "Sitzungstermin" (mündliche Verhandlung) oder "Prüfsumme" bleiben erlaubt. Hauptschutz ist die ausdrückliche Feldauswahl: Aufrufer übergeben gewählte Felder, nie ganze Datenbankzeilen.

### Lesen (`src/lib/audit/read.ts`)
```ts
type ProtokollEintrag = {
  id: string;                    // bigint als Text, zugleich Seitenmarke
  zeitpunkt: Date;
  zeitpunktText: string;         // TT.MM.JJJJ HH:MM:SS, Europe/Berlin (REQ-012, 3; REQ-104, 2)
  benutzer: string;              // actor_label
  aktion: AuditAction; aktionText: string;
  objektTyp: string; objektTypText: string;   // Titel, sonst der Code
  objektId: number | null; objekt: string | null;
  aenderungen: Change[];
};
type Seite = { eintraege: ProtokollEintrag[]; weiter: string | null };  // weiter: Marke für ältere

type ProtokollFilter = { benutzerId: number | null; objektTyp: string | null;
                         von: string | null; bis: string | null };  // von/bis ISO YYYY-MM-DD

function listAuditEntries(actor: SessionUser, filter: ProtokollFilter, nach: string | null):
  Promise<{ ok: true; seite: Seite } | { ok: false; fehler: string[] }>;
// ForbiddenError, wenn actor kein Admin (REQ-012, 16); DatabaseUnavailableError (REQ-012, 17)

type HistorienTyp = {
  objektTyp: string;                                   // z. B. "akte", nie "login"/"user"
  rollen: readonly Role[];                             // wer Objekte dieses Typs sehen darf
  existiert(client: ClientBase, id: number): Promise<boolean>;
};
function readObjectHistory(actor: SessionUser, typ: HistorienTyp, objektId: unknown, nach: string | null):
  Promise<{ ok: true; seite: Seite } | { ok: false; fehler: string }>;
// ForbiddenError, wenn authorize(actor, typ.rollen) nicht ok (REQ-104, 6)
```
- **`listAuditEntries`** (eine Transaktion): Admin prüfen; bei `benutzerId` die E-Mail laden, fehlt der Benutzer → `{ok:false, fehler:[benutzerUnbekannt]}`; dann:
  ```sql
  SELECT … , to_char(occurred_at AT TIME ZONE 'Europe/Berlin', 'DD.MM.YYYY HH24:MI:SS') AS zeitpunkt_text
  FROM audit_log
  WHERE ($1::int IS NULL OR actor_id = $1
         OR (actor_id IS NULL AND action = 'login_failed' AND actor_label = $2))
    AND ($3::text IS NULL OR object_type = $3)
    AND ($4::date IS NULL OR occurred_at >= ($4::date)::timestamp AT TIME ZONE 'Europe/Berlin')
    AND ($5::date IS NULL OR occurred_at < ($5::date + 1)::timestamp AT TIME ZONE 'Europe/Berlin')
    AND ($6::bigint IS NULL OR (occurred_at, id) < (SELECT occurred_at, id FROM audit_log WHERE id = $6))
  ORDER BY occurred_at DESC, id DESC
  LIMIT 51
  ```
  51 Zeilen: die 51. zeigt nur an, dass es weitere gibt (`weiter` = `id` der 50.). Ist `nach` gesetzt und das Ergebnis leer (Marke unbekannt, auf letztem Eintrag oder manipuliert), wird die erste Seite mit denselben Filtern geliefert (REQ-012, 14).
- **`readObjectHistory`**: Rolle prüfen; `typ.objektTyp` in `SYSTEMTYPEN` → `Error` (Programmierfehler). `objektId` als positive Ganzzahl ≤ 2 147 483 647 parsen, sonst `objektNichtGefunden`. Objekt existiert, wenn `typ.existiert` wahr ist oder es Einträge mit diesem Objekt gibt (gelöschte Objekte, REQ-011, 4); sonst `{ok:false, fehler: objektNichtGefunden}` (REQ-104, 5). Abfrage wie oben, aber
  `WHERE ((object_type = $1 AND object_id = $2) OR (parent_type = $1 AND parent_id = $2)) AND object_type NOT IN ('login','user')`. Leere Seite → die aufrufende Ansicht zeigt `MELDUNG_AUDIT.keineAenderungen` (REQ-104, 4).

### Filterprüfung (`src/lib/audit/filter.ts`, rein)
```ts
function parseGermanDate(s: string): string | null;  // "TT.MM.JJJJ" → "JJJJ-MM-TT", sonst null
function parseCursor(v: unknown): string | null;     // 1 bis 19 Ziffern, ohne führende 0, ≤ 2^63-1; sonst null
function parseProtokollFilter(params: Record<string, string | string[] | undefined>,
  bekannteTypen: readonly string[]):
  { ok: true; filter: ProtokollFilter; roh: Record<"benutzer"|"typ"|"von"|"bis", string> }
  | { ok: false; fehler: string[]; roh: Record<"benutzer"|"typ"|"von"|"bis", string> };
```
- `parseGermanDate`: nach `trim()` genau `^\d{2}\.\d{2}\.\d{4}$`; Jahr 1 bis 9999, Monat 1 bis 12, Tag gültig im Monat (Schaltjahr: durch 4, nicht durch 100 außer durch 400).
- `parseProtokollFilter`: leere Werte = kein Filter. Mehrfach übergebener Parameter (Array) = ungültig. `benutzer`: `^[0-9]{1,10}$` und ≤ 2 147 483 647, sonst `benutzerUnbekannt`. `typ`: muss Schlüssel von `OBJEKTTYP_TITEL` sein, sonst `objekttypUnbekannt`. `von`/`bis` ungültig → `vonUngueltig`/`bisUngueltig`; beide gültig und `von > bis` → `zeitraumUmgekehrt`. Alle Fehler werden gesammelt. `roh` enthält die eingegebenen Texte, damit das Formular sie wieder zeigt und die Blätter-Links sie mitnehmen.

### Änderungen an bestehenden Funktionen
| Funktion | Änderung | REQ |
|---|---|---|
| `login(email: unknown, password: unknown, now)` | Nicht-Strings werden wie `""` behandelt. (a) Leere E-Mail/leeres Passwort: `verifyDummy(password)`, dann Transaktion nur mit Eintrag `login_failed`, Akteur `{id: null, label: loginAttemptLabel(email)}`. (b) Unbekannte E-Mail oder deaktiviert (vor der Transaktion erkannt): nach der scrypt-Prüfung Transaktion mit Eintrag `login_failed`, Akteur `{id: user?.id ?? null, label}`; Zähler unverändert. (c) Bekanntes aktives Konto: in der bestehenden Transaktion unter `FOR UPDATE`; inzwischen deaktiviert → `login_failed`, sonst `wasLocked = locked_until !== null && now < locked_until`; nicht erlaubt → `login_failed`, und wenn `!wasLocked && next.lockedUntil !== null` zusätzlich `account_locked` (danach, Akteur = Konto); erlaubt → Sitzung anlegen und `login_succeeded`. Kein `try/catch` in `login`: jeder Fehler rollt Zähler, Sperre und Sitzung zurück. | REQ-013, 1 bis 3, 5, 6; REQ-103, 1 bis 6 |
| `anmelden` (Action) | Formularwerte ohne eigene Typprüfung an `login` (fehlendes Feld → `null` → wie `""`); `DatabaseUnavailableError` **oder** `AuditWriteError` → `MELDUNG.anmeldungTechnisch` | REQ-013, 2; REQ-103, 5 und 6 |
| `logout(user, token, now)` (neu, `session.ts`) | Token ungültig → nichts. `DELETE FROM sessions WHERE token_hash = $1 AND user_id = $2`; nur bei `rowCount === 1` danach eigene Transaktion mit Eintrag `logout`. Fehler beim Eintrag (jede Art) → `console.error("Abmeldung: Protokolleintrag konnte nicht gespeichert werden (Benutzer-ID n, Fehlercode c).")`, nicht weiterwerfen. Fehler beim Löschen → weiterwerfen wie bisher. | REQ-013, 4; REQ-103, 7 und 9 |
| `abmelden` (Action) | `logout(user, token, new Date())` statt `endSession` | REQ-013, 4 |
| `createUser(actor, input, now = new Date())` | `INSERT … RETURNING id`, dann `recordChange` mit `after = {"E-Mail", "Rolle": ROLLEN_TITEL[role], "Status": "aktiv"}` | REQ-102, 1 und 6 |
| `changeRole(actor, id, role, now = new Date())` | Ziel zusätzlich mit `email` laden; Rolle gleich → `ok` ohne Update und ohne Eintrag; sonst Update und `recordChange` `{"Rolle"}` vorher/nachher | REQ-102, 2, 9 und 12 |
| `deactivateUser(actor, id, now = new Date())` | nach Update `recordChange` `{"Status": "aktiv"}` → `{"Status": "deaktiviert"}`; bereits deaktiviert → kein Eintrag. Das Löschen der Sitzungen ist keine Abmeldung (kein `logout`-Eintrag, REQ-103, Annahme) | REQ-102, 3, 9 und 12 |
| `changeInitialPassword(user, pw, now = new Date())` | nur wenn das bedingte `UPDATE` `rowCount === 1` liefert: `recordAudit` `password_changed`, Objekt = Benutzer, `changes: []` | REQ-102, 4 und 6 |
| alle vier oben | `AuditWriteError` außerhalb von `withTransaction` fangen → `{ok:false, fehler: MELDUNG_AUDIT.nichtProtokolliert}` (Rollback ist dann bereits erfolgt) | REQ-102, 7 |
| `startup(env, opts?)` / `createFirstAdmin` | `opts.now` (optional, für Tests; sonst `new Date()` einmal zu Beginn von `startup`); `INSERT … RETURNING id`, dann `recordChange` mit `SYSTEM_ACTOR`, Werte wie `createUser` mit Rolle "Admin"; `AuditWriteError` → `StartupError(PREFIX + MELDUNG_AUDIT.startAbbruch)`; Rollback | REQ-102, 5 und 8 |

Objekt bei Benutzereinträgen: `object = {type: "user", id}`, `objectLabel` = E-Mail des Kontos. Anmeldeereignisse: `objectType = "login"`, `objectId = null`, `objectLabel = null`.

### Seite `/protokoll`
| Element | Vertrag |
|---|---|
| Zugriff | erste Anweisung `requireRole(ROLLEN_ADMIN)`; andere Rollen → `/keine-berechtigung` (REQ-012, 16) |
| Parameter (`GET`) | `benutzer` (ID), `typ` (Code), `von`, `bis` (`TT.MM.JJJJ`), `nach` (Seitenmarke) |
| Filterformular | `<form method="get">` mit Auswahl "Benutzer" (alle Benutzer aus `listUsers`, deaktivierte mit Zusatz "(deaktiviert)", Option "Alle"), Auswahl "Objekttyp" (`OBJEKTTYP_TITEL`, Option "Alle"), Textfelder "Von" und "Bis" (Platzhalter `TT.MM.JJJJ`), Schaltfläche "Filtern", Link "Filter zurücksetzen" |
| Fehler | alle Fehlermeldungen als `<p role="alert">`; dann **keine** Tabelle (REQ-012, 11 bis 13) |
| Tabelle | Spalten "Zeitpunkt", "Benutzer", "Ereignis", "Objekttyp", "Objekt", "Änderungen"; fehlendes Objekt (Anmeldeereignisse) als "–"; Änderungen als Liste `Feld: alt → neu`, fehlende Seite als "–", `null` als "(leer)"; keine Änderungen → leere Zelle |
| Leer | "Keine Einträge gefunden." (REQ-012, 10) |
| Blättern | Link "Ältere Einträge" (`?<roh-Filter>&nach=<weiter>`), nur wenn `weiter`; Link "Zu den neuesten Einträgen" (`?<roh-Filter>`), nur wenn `nach` gesetzt war (REQ-012, 9) |
| Ändernde Vorgänge | keine; kein `"use server"` unter `protokoll/` |

### Meldungstexte (`src/lib/audit/messages.ts`, Art. 14)
- `keineEintraege`: "Keine Einträge gefunden."
- `keineAenderungen`: "Keine Änderungen protokolliert."
- `objektNichtGefunden`: "Das Objekt wurde nicht gefunden."
- `vonUngueltig`: "Das Datum im Feld „Von“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben."
- `bisUngueltig`: "Das Datum im Feld „Bis“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben."
- `zeitraumUmgekehrt`: "Das Anfangsdatum liegt nach dem Enddatum."
- `objekttypUnbekannt`: "Unbekannter Objekttyp."
- `benutzerUnbekannt`: "Der gewählte Benutzer existiert nicht."
- `nichtProtokolliert`: "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut."
- `startAbbruch`: "Der Protokolleintrag zum ersten Admin konnte nicht gespeichert werden." (`startup` setzt wie bei allen Startfehlern "Start abgebrochen: " davor)
- `ungueltigeEingabe`: "ungültige Eingabe" (Wert im Eintrag, REQ-103, 4)
- `system`: "System" (Benutzer beim ersten Admin, REQ-102, 5)

## Datenmodell
`db/migrations/0002_audit.sql`:
```sql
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
```
- Statement-Trigger: lehnt auch Anweisungen ab, die keine Zeile treffen. Ein `TRUNCATE users … CASCADE` scheitert damit ebenfalls (gewollt, REQ-011, 4).
- Fremdschlüssel `actor_id` ohne Kaskade: ein Benutzer mit Einträgen kann nicht gelöscht werden (`23503`); `object_id` und `parent_id` haben keinen Fremdschlüssel, weil Einträge gelöschte Objekte überdauern (REQ-011, 4).
- `object_label` ist eine Momentaufnahme (z. B. E-Mail, später Aktenzeichen), damit gelöschte Objekte im Protokoll erkennbar bleiben.
- `changes`: `[{"feld": "Rolle", "alt": "Lesen", "neu": "Admin"}]`; Schlüssel `alt` bzw. `neu` fehlen bei `created` bzw. `deleted`. `pg` liefert `jsonb` als Objekt, `bigint` als String.
- Spätere Migrationen ändern bestehende Einträge nie (kein `UPDATE`/`DELETE` auf `audit_log`, kein Abschalten des Triggers zum Nachbefüllen); neue Spalten bekommen für Altbestände `NULL` oder einen `DEFAULT`, Korrekturen entstehen nur als neue Einträge (ADR 0005).
- Invarianten: kein Eintrag wird nach dem Einfügen geändert oder entfernt; jeder Eintrag hat Zeitpunkt, Benutzerbezeichnung, Aktion, Objekttyp; Anmelde- und Benutzereinträge haben kein übergeordnetes Objekt.

## Fehlerbehandlung
| Fehlerfall | Erkennung | Reaktion | REQ |
|---|---|---|---|
| Speichern des Eintrags zu einer Fachdatenänderung schlägt fehl | Fehler beim `INSERT` in `recordAudit` → `AuditWriteError` (bzw. `DatabaseUnavailableError`) | Transaktion des Aufrufers wird zurückgerollt, Fachdaten unverändert; Feature übersetzt außerhalb der Transaktion in `nichtProtokolliert` (Muster im Beispielobjekt) | REQ-010, 2 |
| Speichervorgang ändert keinen Wert | `diffFields` leer | `recordChange` liefert `false`, kein Eintrag | REQ-010, 6 |
| Änderung selbst wird abgelehnt oder scheitert | Validierung vor dem Schreiben bzw. Fehler in der Transaktion | kein Aufruf von `recordChange` bzw. Rollback inklusive Eintrag | REQ-010, 7 |
| Zwei Benutzer ändern dasselbe Objekt gleichzeitig | Vorher-Zustand unter `SELECT … FOR UPDATE` (Regel 2, ADR 0005) | Änderungen serialisiert; alter Wert jedes Eintrags = unmittelbar zuvor gespeicherter Wert | REQ-010, 8 |
| Feldname enthält Passwort, Token, Sitzung | Prüfung in `recordAudit` | `Error` (Programmierfehler) ohne Werte, Transaktion scheitert | REQ-010, 9; REQ-102, 6 |
| Ändern, Löschen oder Leeren eines Eintrags (beliebige Rolle, beliebiger Weg) | keine Funktion in der Anwendung; Trigger `audit_log_immutable` | Datenbank lehnt mit `IP011` ab, Eintrag unverändert; `/protokoll` hat keine Action, `POST` ändert nichts | REQ-011, 1 und 2 |
| Benutzer oder Zeitpunkt aus Anfrage übernommen | – (Vorbeugung) | Akteur nur aus `requireRole`/`SessionUser` bzw. DB, Zeit aus `now` des Servers; kein Formularfeld wird gelesen | REQ-011, 3 |
| Objekt gelöscht, Konto deaktiviert | – | Einträge bleiben (Trigger, FK ohne Kaskade); Historie findet gelöschte Objekte über ihre Einträge | REQ-011, 4 |
| Kein Eintrag passt zu den Filtern | leere Seite ohne `nach` | "Keine Einträge gefunden." | REQ-012, 10 |
| Anfangsdatum nach Enddatum | `parseProtokollFilter` | `zeitraumUmgekehrt`, keine Tabelle | REQ-012, 11 |
| Datum nicht `TT.MM.JJJJ` oder kein Kalendertag (31.04., 29.02. ohne Schaltjahr, 00.01.) | `parseGermanDate` → `null` | `vonUngueltig`/`bisUngueltig`, keine Tabelle | REQ-012, 12 |
| Unbekannter Objekttyp, Benutzer-ID ungültig oder nicht vorhanden, Parameter mehrfach | `parseProtokollFilter`; Benutzer-Lookup in `listAuditEntries` | `objekttypUnbekannt`/`benutzerUnbekannt`, keine Tabelle | REQ-012, 13 |
| Ungültige oder nicht vorhandene Seite | `parseCursor` → `null`, oder Ergebnis mit Marke leer | erste Seite mit denselben Filtern | REQ-012, 14 |
| Neue Einträge während des Blätterns | Keyset auf unveränderlichem `(occurred_at, id)` | keine Doppelten, keine Lücken bei beim Öffnen vorhandenen Einträgen | REQ-012, 15 |
| Nicht-Admin ruft `/protokoll` auf | `requireRole(ROLLEN_ADMIN)`; zusätzlich `listAuditEntries` → `ForbiddenError` | Umleitung `/keine-berechtigung`, keine Einträge | REQ-012, 16 |
| Datenbank nicht erreichbar beim Lesen | `DatabaseUnavailableError` | `error.tsx` (deutsche Meldung), keine Teilliste (eine Abfrage) | REQ-012, 17; REQ-104, 7 |
| Eintrag zu erfolgreicher Anmeldung nicht speicherbar | Fehler in der Login-Transaktion | Rollback: keine Sitzung, Zähler unverändert; Meldung "derzeit nicht möglich" | REQ-013, 6; REQ-103, 5 |
| Gleichzeitige Anmeldeversuche für ein Konto | `FOR UPDATE` auf die Benutzerzeile; `wasLocked` unter der Sperre | je Versuch genau ein Eintrag, je Sperre genau ein "Konto gesperrt" | REQ-103, 3 |
| Eingegebene E-Mail leer, > 254 Zeichen oder ungültig | `loginAttemptLabel` | Eintrag mit "ungültige Eingabe" | REQ-103, 4 |
| Eintrag zu Fehlversuch oder Sperre nicht speicherbar | Fehler in der Transaktion (auch im Pfad unbekannte E-Mail/deaktiviert) | Rollback: Zähler und Sperre unverändert; Meldung "derzeit nicht möglich" | REQ-103, 6 |
| Eintrag zu Abmeldung nicht speicherbar | Fehler in der zweiten Transaktion von `logout` | Sitzung ist bereits gelöscht, Cookie wird gelöscht, Umleitung zur Anmeldung; nur `console.error` mit Benutzer-ID und Fehlercode | REQ-103, 7 |
| Dieselbe Sitzung wird mehrfach abgemeldet (gleichzeitig oder nacheinander) | `DELETE … ` liefert nur beim ersten Vorgang `rowCount === 1`; spätere Aufrufe scheitern schon an `requireRole` | genau ein Eintrag "Abmeldung" | REQ-103, 9 |
| Nicht als Text übermittelte oder fehlende Anmeldefelder | `typeof !== "string"` in `login` | wie `""`: `verifyDummy`, Eintrag "Anmeldung fehlgeschlagen" mit "ungültige Eingabe" bzw. E-Mail, einheitliche Meldung | REQ-013, 2; REQ-103, 4 |
| Eintrag zu Benutzerverwaltung oder Passwortwechsel nicht speicherbar | `AuditWriteError` außerhalb der Transaktion | `{ok:false, fehler: nichtProtokolliert}`, Benutzer unverändert, Meldung im Formular | REQ-102, 7 |
| Eintrag zum ersten Admin beim Start nicht speicherbar | `AuditWriteError` in `createFirstAdmin` | Rollback, `StartupError(startAbbruch)`, Exit-Code 1, kein Admin | REQ-102, 8 |
| Benutzeraktion abgelehnt (doppelte E-Mail, letzter Admin, ungültige E-Mail oder Rolle, zu kurzes Startpasswort, unbekannte ID; Passwortwechsel zu kurz, gleich dem alten oder nicht nötig) | bestehende Prüfungen vor bzw. in der Transaktion | kein `recordChange`-/`recordAudit`-Aufruf bzw. Rollback | REQ-102, 9 |
| Benutzeraktion ohne Wertänderung (gleiche Rolle, bereits deaktiviert) | Vergleich vor dem Update bzw. `recordChange` liefert `false` | `ok`, kein Eintrag | REQ-102, 12 |
| Historie eines Objekts ohne Einträge | leere Seite | `keineAenderungen` | REQ-104, 4 |
| Objekt existiert nicht und hat nie existiert, oder ID ungültig | `typ.existiert` falsch und keine Einträge | `{ok:false, fehler: objektNichtGefunden}`, keine Einträge | REQ-104, 5 |
| Benutzer darf das Objekt nicht sehen | `authorize(actor, typ.rollen)` | `ForbiddenError`; die Ansicht des Features leitet wie `requireRole` um | REQ-104, 6 |
| Historie für Systemtyp angefragt | `typ.objektTyp` in `SYSTEMTYPEN` | `Error` (Programmierfehler); zusätzlich schließt die Abfrage Systemtypen aus | REQ-102, 11; REQ-103, 8 |
| Verbindung bricht beim Schreiben ab | `classifyDatabaseError` | `DatabaseUnavailableError`, Rollback; Anmeldung "derzeit nicht möglich", sonst `error.tsx` | REQ-010, 2 |

## Sicherheit
**Vertrauensgrenzen:** Browser ↔ Server (Suchparameter von `/protokoll`, Formularfelder der Anmeldung, die als eingegebene E-Mail ins Protokoll gelangen), Server ↔ PostgreSQL (vertrauenswürdig).

**Schützenswert:** Integrität des Protokolls (Art. 12), personenbezogene Daten im Protokoll (E-Mail-Adressen, auch eingegebene bei Fehlversuchen; Zeitpunkte von An- und Abmeldungen), Vertraulichkeit der protokollierten Fachdatenwerte (Art. 11), Passwörter.

| Bedrohung | Gegenmaßnahme | Restrisiko |
|---|---|---|
| Spuren verwischen über die Anwendung (Eintrag ändern oder löschen, auch als Admin) | keine Funktion dafür; Statement-Trigger gegen `UPDATE`/`DELETE`/`TRUNCATE`; Vertragstest gegen entsprechendes SQL in `src/**` | Die Anwendung verbindet sich als Eigentümer der Tabelle und darf damit DDL ausführen: Wer direkten DB-Zugriff hat **oder eine SQL-Injection in der Anwendung findet**, kann den Trigger entfernen und Einträge ändern. Gegenmaßnahme dafür sind ausschließlich parametrisierte Abfragen (ADR 0002); eine eigene Datenbankrolle ohne DDL-Rechte ist nicht Teil der Spec (ADR 0005, Option 4) |
| Änderung ohne Eintrag (Eintrag scheitert, Änderung bleibt) | gleiche Transaktion, kein `try/catch` innerhalb der Transaktion | Abmeldung bewusst ausgenommen (REQ-103, 7) |
| Gefälschter Benutzer oder Zeitpunkt | Akteur aus der serverseitigen Sitzung, Zeit vom Server; keine Formularfelder dafür | – |
| Einsicht in das Protokoll durch Nicht-Admins | `requireRole(ROLLEN_ADMIN)` auf der Seite und `ForbiddenError` in `listAuditEntries`; Historien schließen Anmelde- und Benutzereinträge aus | – |
| Passwort im Protokoll (ins E-Mail-Feld getippt, Hash in Benutzerwerten, Werte in Fehlermeldungen von `pg`) | nur gültige E-Mail gespeichert, sonst "ungültige Eingabe"; ausdrückliche Feldauswahl; verbotene Feldnamen; `AuditWriteError` ohne `cause`/`detail`; Eigenschaftstest | Ein Passwort in der Form einer E-Mail-Adresse ist nicht erkennbar und wird gespeichert (REQ-103, Annahme) |
| Protokoll fluten durch anonyme Fehlversuche | `actor_label` höchstens 254 Zeichen, keine weiteren Werte; **jeder** Anmeldeversuch, auch mit leerer oder fehlender Eingabe, kostet eine scrypt-Prüfung (ca. 100 ms CPU), bevor eine Zeile entsteht | Kein Limit pro Quelle (wie im Auth-Design); mehrere parallele Angreifer erreichen mehrere Zeilen pro Sekunde je CPU-Kern; Aufbewahrung nicht Teil der Spec |
| Gespeichertes XSS über eingegebene E-Mail oder Fachdatenwerte | React escapet; kein `dangerouslySetInnerHTML`; Test mit `<script>` im Wert | – |
| Manipulierte Suchparameter (SQL-Injection, Überlauf) | nur parametrisierte, feste SQL-Bausteine; Datum streng geparst, Typ gegen feste Liste, IDs als begrenzte Ziffernfolgen | – |
| Abmeldung scheitert wegen Protokollfehler, Sitzung bleibt offen | Sitzung wird zuerst gelöscht, Eintragsfehler nur protokolliert | – |
| Blockade der Anmeldung durch gezielt herbeigeführten Protokollfehler | fail closed (Spec-Vorgabe REQ-103, 5 und 6) | Wer das Schreiben ins Protokoll verhindern kann, kann Anmeldungen verhindern (nur Verfügbarkeit) |
| Benutzer-Enumeration über Antwortzeit | genau eine scrypt-Prüfung in allen Pfaden (auch leere Eingabe); auch unbekannte E-Mail und deaktiviertes Konto schreiben in einer Transaktion | Unterschiede im Millisekundenbereich (Sperrabfrage nur bei bekanntem Konto), wie bisher |
| CSRF auf `/protokoll` | nur `GET` ohne Seiteneffekte | – |

## Test-Eigenschaften
Mit fast-check; Datenbank-Eigenschaften mit kleiner `numRuns` (10 bis 25), reine Funktionen mit Standardanzahl.
- **A1 (REQ-010, 3 bis 6):** Für alle Paare `before`/`after` von `AuditRecord` gilt: `diffFields` enthält genau die Felder mit verschiedenem Wert; `before` mit den `neu`-Werten überschrieben ergibt `after` (fehlende Felder als `null`); leer genau dann, wenn beide gleich sind. `recordChange` mit `before = null` liefert alle Felder von `after` nur mit `neu`, mit `after = null` alle Felder von `before` nur mit `alt`.
- **A2 (REQ-010, 1, 7 und 8; echte DB):** Für jede Folge von Änderungen am Beispielobjekt durch 2 bis 4 gleichzeitige Arbeiter, einschließlich abgelehnter (CHECK-Verletzung) und wirkungsloser: Anzahl der Einträge = Anzahl tatsächlicher Änderungen; je Feld ist der alte Wert jedes Eintrags (nach `id`) der neue Wert des vorherigen bzw. der Anfangswert; der letzte neue Wert ist der Endzustand.
- **A3 (REQ-012, 3; REQ-104, 2; echte DB):** Für jede Menge von Zeitpunkten zwischen 1996 und 2100 stimmt `zeitpunktText` mit einem Referenzmodell überein (MEZ = UTC+1, MESZ = UTC+2 vom letzten Sonntag im März 01:00 UTC bis zum letzten Sonntag im Oktober 01:00 UTC) und hat die Form `^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$`.
- **A4 (REQ-012, 5, 6, 12):** Für jedes gültige Datum (Jahr 1 bis 9999) gilt `parseGermanDate(format(d)) = iso(d)`; für jeden String, der nicht genau diese Form hat oder keinen Kalendertag bezeichnet (Referenz: `Date.UTC`-Rundreise), gilt `null`.
- **A5 (REQ-012, 1, 9, 14, 15; echte DB):** Für jede Menge von Einträgen (Zeitpunkte mit Gleichständen) und jede Folge von neuen Einträgen zwischen dem Abruf der Seiten gilt: die aneinandergehängten Seiten enthalten keinen Eintrag doppelt, jeden beim Abruf der ersten Seite vorhandenen genau einmal, jede Seite höchstens 50, und die Reihenfolge ist `occurred_at DESC, id DESC`.
- **A6 (REQ-012, 4 bis 8; REQ-102, 10; echte DB):** Für jede Menge von Einträgen und jede Kombination aus Benutzer, Objekttyp, Von und Bis entspricht das Ergebnis einem Referenzfilter im Speicher (Tagesgrenzen nach dem Referenzmodell aus A3, Fehlversuche mit eingegebener E-Mail des Benutzers eingeschlossen).
- **A7 (REQ-013, 5; REQ-103, 4; REQ-010, 9; REQ-102, 6):** Für jede Eingabe gilt `loginAttemptLabel(e)` ist `normalizeEmail(e)` genau dann, wenn `isValidEmail(e)`, sonst "ungültige Eingabe". Für jede Folge von Anmeldungen (Passwortfeld), Benutzeranlagen und Passwortwechseln mit zufälligen Passwörtern (echte DB, kleine `numRuns`) enthält keine Zeile von `audit_log` (als Text) ein im **Passwortfeld** eingegebenes Passwort, ein Startpasswort oder einen gespeicherten Hash, sofern das Passwort nicht Teilstring der eingegebenen E-Mail, einer E-Mail-Adresse oder der festen Texte ist. Ein Passwort im E-Mail-Feld wird genau dann gespeichert, wenn es eine gültige E-Mail-Adresse ist (REQ-103, Annahme); das prüft der reine Teil.
- **A8 (REQ-011, 1 und 2; echte DB):** Für jeden Bestand an Einträgen und jede zufällige `UPDATE`-Anweisung (Spalte außer `id`, typkorrekter Wert, beliebige `WHERE`-Bedingung auch ohne Treffer) bzw. `DELETE` mit beliebiger Bedingung gilt: die Anweisung scheitert mit SQLSTATE `IP011`, und der Inhalt von `audit_log` ist danach unverändert. Zusätzlich (Beispiele, keine Eigenschaft): `TRUNCATE` → `IP011`; ungültige Anweisungen (z. B. Typfehler) scheitern ebenfalls und ändern nichts.
- **A9 (REQ-104, 1, 8, 9; REQ-102, 11; REQ-103, 8; echte DB):** Für jeden zufälligen Baum aus Beispielobjekten mit untergeordneten Objekten und für zufällige Anmelde- und Benutzerereignisse gilt: die Historie eines Objekts enthält genau dessen Einträge und die seiner direkten Kinder, absteigend sortiert, und nie einen Eintrag vom Typ `login` oder `user`.

## Testaufbau
- **Testdatenbank (`tests/support/db.ts`):** `reset()` und `beforeEach` leeren zusätzlich `audit_log`, festgelegt auf: `BEGIN; SET LOCAL session_replication_role = replica; TRUNCATE audit_log, users, sessions RESTART IDENTITY CASCADE; COMMIT` (in der Rolle `replica` feuern normale Trigger nicht, auch `TRUNCATE`-Trigger; der Testserver-Benutzer ist Superuser, in CI und lokal `postgres`). Nur in `tests/support`; der Vertragstest prüft den Trigger im Normalbetrieb. Neue Hilfen: `auditEntries()` (alle Zeilen nach `id`), `insertAuditEntry(roh)` (direktes `INSERT` mit vorgegebenem `occurred_at`, für Filter- und Seitentests), `failAuditInserts()` / `restoreAuditInserts()` (Test-Trigger `test_audit_insert_fails` `BEFORE INSERT ON audit_log`, der mit SQLSTATE `IPT01` abbricht; echte Datenbank, kein Mock, Art. 6), `dropConnectionOnAuditInsert()` / `restoreAuditInserts()` (Test-Trigger `test_audit_insert_disconnects`, der `pg_terminate_backend(pg_backend_pid())` aufruft: echter Verbindungsabbruch genau beim Schreiben des Eintrags, für `DatabaseUnavailableError`).
- **Beispielobjekt (`tests/support/audit-beispiel.ts`):** `setupBeispiel(db)` registriert ein `beforeEach`, das `beispiel` und `beispiel_kind` mit `RESTART IDENTITY` leert (nach dem Reset von `audit_log`, damit IDs und Einträge zusammenpassen), und legt in `beforeAll` an: `beispiel (id integer identity, name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100), menge integer)` und `beispiel_kind (id integer identity, beispiel_id integer NOT NULL, text text NOT NULL)`; Funktionen `anlegen`, `aendern`, `loeschen` (und für Kinder mit `parent = {type: "beispiel", id}`) nach den Regeln aus ADR 0005: `withTransaction`, `SELECT … FOR UPDATE`, `recordChange`, `AuditWriteError` → `{ok:false, fehler: nichtProtokolliert}`; `historienTyp` (`rollen: ROLLEN_ALLE`, `existiert` per `SELECT`) und ein zweiter mit `rollen: ROLLEN_ADMIN` für REQ-104, 6. Nichts davon liegt in `db/migrations` oder `src`.
- **Akzeptanz (`tests/acceptance/support/db.ts`):** `auditEntries(filter)`, `insertAuditEntries(rows)` (viele Einträge für Seitentests), `failAuditInserts()` / `restoreAuditInserts()` gegen `ipms_e2e` (immer in `finally` wiederherstellen; `workers: 1`). Tests grenzen ihre Einträge über eindeutige E-Mail-Adressen ab, weil die Datenbank geteilt ist.
- **Datenbankausfall:** `tests/acceptance/db-ausfall.spec.ts` wird ergänzt: ein angemeldeter Admin des zweiten Servers ruft nach dem Sperren `/protokoll` auf → deutsche Fehlerseite.
- Coverage: `src/lib/audit/**` fällt unter die bestehende Grenze von 80 % für `src/lib/**`.

## Verfassungs-Check
- [x] Einfachheit (Art. 7): keine neue Abhängigkeit; eine Tabelle, ein Trigger, zwei Schreibfunktionen (`recordAudit` für Ereignisse ohne Feldvergleich, `recordChange` für Änderungen), zwei Lesefunktionen. Zeitzone und Format übernimmt PostgreSQL (`AT TIME ZONE`, `to_char`) statt eigener Logik. Einzige Erweiterungsstelle für spätere Features ist `HistorienTyp` mit Rollen und Existenzprüfung, weil REQ-104, 5 und 6 sonst nicht erfüllbar sind; der Konstante `OBJEKTTYP_TITEL` fügt jedes Feature seinen Typ hinzu. Strukturregel für alle Fachdaten-Features in ADR 0005.
- [x] Echt vor Attrappe (Art. 6): alle Tests gegen echtes PostgreSQL; Schreibfehler werden mit einem echten Trigger in der Testdatenbank erzeugt, nicht gemockt; Beispielobjekt als echte Tabelle im Testschema.
- [x] Sicher als Standard (Art. 8): Bedrohungsbetrachtung oben; Suchparameter streng validiert; keine Secrets.
- [x] Ehrlich scheitern (Art. 9): jedes FALLS-Kriterium hat eine Zeile; Schreibfehler werden mit Aktion, Objekttyp und Fehlercode protokolliert; der einzige nicht weitergegebene Fehler (Abmeldung) wird im Betriebsprotokoll gemeldet, wie REQ-103, 7 verlangt.
- [x] Prüfungen nicht abgeschwächt (Art. 10): Vertragstest der Prüfregel wird um `/protokoll` erweitert; das Leeren in `tests/support` umgeht den Trigger nur zum Aufräumen, ein eigener Vertragstest belegt ihn.
- [x] Vertraulichkeit (Art. 11): Gesamtprotokoll nur für Admins, serverseitig doppelt geprüft; Historie mit den Rollen des Fachdaten-Features; keine Passwörter oder Hashes im Protokoll.
- [x] Nachvollziehbarkeit (Art. 12): Kern dieses Features; Unveränderlichkeit technisch in der Datenbank erzwungen.
- [x] Fristen (Art. 13): das Audit-Modul rechnet nicht mit Fristen; Werte werden als Anzeigetext des Features gespeichert (Datum `TT.MM.JJJJ`).
- [x] Deutsche Oberfläche (Art. 14): alle Texte Deutsch; Datum `TT.MM.JJJJ`, Zeitpunkt `TT.MM.JJJJ HH:MM:SS` in deutscher Zeit.

## Abweichungen
Keine.

## Offene Fragen
Keine blockierenden. Zur Bestätigung im Review:
1. Eine Zuordnung Akte–Beteiligter erscheint mit einem einzigen Verweis nur in der Historie der Akte, nicht in der des Beteiligten. Die Spec verlangt nur Ersteres (REQ-104, 8). Vorschlag: Entscheidung dem Feature Akten überlassen (ggf. Migration und Ergänzung von ADR 0005).
