# Design: Benutzer, Login und Rollen

Umsetzt: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005 (die Protokollierung von Anmeldeereignissen und Benutzeränderungen, REQ-013, REQ-102 und REQ-103, ist nicht Teil dieses Designs; sie ist in `specs/features/audit/design.md` beschrieben und in `login`, `logout`, `users.ts` und `startup.ts` umgesetzt)

Entscheidungen: ADR 0002 (Datenbankzugriff mit `pg`), ADR 0003 (Login und Sitzungen).

## Ansatz
- **Logik in `src/lib/**`** (Coverage-Grenze 80 %), ohne Abhängigkeit von `next/*`: Validierung, Passwort-Hash, Sperrlogik, Sitzungen, Benutzerverwaltung, Start (Migrationen und erster Admin). Funktionen bekommen die aktuelle Zeit als Parameter `now: Date`, damit Tests die Uhr steuern.
- **Next.js-Anbindung in `src/app/**`**: Seiten (Server Components), Formulare (Client Components mit `useActionState`), Server Actions für alle ändernden Vorgänge, ein Route Handler als Datenschnittstelle. Die zentrale Prüfung `requireRole` liest das Cookie, ruft die Logik und leitet um.
- **`src/proxy.ts`** (Next.js 16, ersetzt `middleware.ts`; Node.js-Laufzeit): nur Vorfilter ohne Datenbank. Kein Sitzungs-Cookie und Pfad nicht öffentlich → Seiten: Umleitung `307` nach `/anmeldung`; `/api/**`: `401`. Matcher schließt `_next/static`, `_next/image`, `favicon.ico` aus.
- **`src/instrumentation.ts`**: `register()` fragt `shouldRunStartup(process.env)` (lib). Die Funktion ist nur wahr bei `NEXT_RUNTIME === 'nodejs'` und `NEXT_PHASE !== 'phase-production-build'`, damit `next build` weder Datenbank noch Admin-Konfiguration braucht und nie abbricht. Bei wahr lädt `register()` dynamisch `src/lib/startup.ts` und ruft `startup(process.env)`. Fehler: Meldung nach `stderr`, `process.exit(1)`.
- **Route-Gruppe `src/app/(geschuetzt)/`**: Alle geschützten Seiten außer dem Passwortwechsel liegen darin. Ihr `layout.tsx` ruft `requireRole(ROLLEN_ALLE)` und zeigt den Kopf (angemeldeter Benutzer, Abmelden, Link "Benutzer" für Admins). **Zusätzlich** ruft jede Seite selbst `requireRole` auf, weil Layouts bei clientseitiger Navigation nicht neu gerendert werden und deshalb nicht als alleinige Prüfung taugen. Das Root-Layout liest keine Sitzung und enthält keine Daten.
- **Datenfluss Anmeldung:** Formular → Server Action `anmelden` → `login(email, passwort, now)` → bei Erfolg Cookie setzen und `redirect('/')` bzw. `redirect('/passwort-aendern')`; sonst einheitliche Fehlermeldung im Formular. Ruft jemand mit gültiger Sitzung `/anmeldung` auf, leitet die Seite weiter: ausstehender Wechsel → `/passwort-aendern`, sonst → `/`. Ohne gültige Sitzung zeigt sie das Formular.
- **Datenfluss geschützte Seite:** Proxy (Cookie vorhanden?) → Layout und Seite rufen `await requireRole(…)` → `checkAccess(token, now, rollen, optionen)` (lib) → Sitzung auflösen und `last_activity` setzen → Ergebnis: Benutzer oder Umleitung.
- **Datenbank nicht erreichbar (REQ-001, 8):** Fehler aus `pg` werden in `src/lib/**` mit Kontext als `DatabaseUnavailableError` weitergegeben, nie als "nicht angemeldet" oder "angemeldet" gewertet. Die Server Action `anmelden` zeigt "Die Anmeldung ist derzeit nicht möglich …"; Seiten und andere Actions landen bei `src/app/error.tsx` bzw. `src/app/global-error.tsx` (deutsche Meldung, ohne technische Details); `requireApiRole` bzw. der Route Handler antwortet `503 {"fehler":"Dienst vorübergehend nicht verfügbar."}`. Laufende Transaktionen werden zurückgerollt, es ändert sich nichts.

### Entscheidungen aus der Analyse
- **Einzige Datenschnittstelle `GET /api/sitzung`:** Sie liefert nur, was die Oberfläche ohnehin zeigt (E-Mail, Rolle), und ist der Prüfstein für REQ-002, 2 und REQ-005, 11. Spätere Features bringen eigene Schnittstellen mit derselben Prüfung.
- **Einheitliche Meldung erwähnt die mögliche Sperre:** Eine eigene Sperrmeldung würde verraten, dass das Konto existiert. Text siehe "Meldungstexte".
- **Annahme: "12 Zeichen" heißt 12 Unicode-Codepoints** (`[...pw].length`), nicht Bytes und nicht Graphemcluster. Passwörter werden weder getrimmt noch normalisiert; Leerzeichen am Rand gehören zum Passwort.
- **Abmelden** ist eine Server Action mit `requireRole(ROLLEN_ALLE, { allowPendingPasswordChange: true })`; ohne gültige Sitzung führt das zur Anmeldung, was dem Ergebnis des Abmeldens entspricht. Damit gilt die Prüfregel ohne Ausnahme.

### Seiten und Routen
| Pfad | Zweck | Zugriff |
|---|---|---|
| `/anmeldung` | Anmeldeformular; mit gültiger Sitzung Weiterleitung nach `/` bzw. `/passwort-aendern` | öffentlich |
| `/` (`(geschuetzt)/page.tsx`) | Startseite (bestehend, verschoben) | alle Rollen, kein ausstehender Passwortwechsel |
| `/passwort-aendern` | Pflicht-Passwortwechsel, mit Abmelden | nur Benutzer mit ausstehendem Wechsel; andere → `/` |
| `/benutzer` (`(geschuetzt)/benutzer`) | Liste, Anlegen, Rolle ändern, Deaktivieren | `admin` |
| `/keine-berechtigung` (`(geschuetzt)/keine-berechtigung`) | Hinweis "Keine Berechtigung für diese Seite." | alle angemeldeten |
| Server Action `abmelden` | im Kopf der geschützten Seiten und auf `/passwort-aendern` | angemeldete, auch mit ausstehendem Wechsel |
| `GET /api/sitzung` | Datenschnittstelle: aktueller Benutzer | alle Rollen, kein ausstehender Wechsel |

### Codestruktur
```
db/migrations/0001_auth.sql
docker-compose.yml                    PostgreSQL 17 für Entwicklung und Tests
.env.example                          Platzhalter für DATABASE_URL, IPMS_ADMIN_EMAIL, IPMS_ADMIN_PASSWORD
src/instrumentation.ts                Start-Hook
src/proxy.ts                          Vorfilter
src/lib/db/pool.ts                    getPool(), withTransaction()
src/lib/db/migrate.ts                 migrate(client, verzeichnis)
src/lib/auth/roles.ts                 Role, ROLLEN_*, authorize()
src/lib/auth/validation.ts            normalizeEmail, isValidEmail, isPasswordLongEnough, parseRole
src/lib/auth/password.ts              hashPassword, verifyPassword, verifyDummy
src/lib/auth/lockout.ts               evaluateAttempt() (rein)
src/lib/auth/session.ts               createSession, resolveSession, endSession, isSessionAlive, isWellFormedToken
src/lib/auth/login.ts                 login()
src/lib/auth/access.ts                checkAccess()
src/lib/auth/users.ts                 listUsers, createUser, changeRole, deactivateUser, changeInitialPassword
src/lib/auth/messages.ts              alle Meldungstexte (Deutsch)
src/lib/startup.ts                    shouldRunStartup, readAdminConfig, startup
src/app/layout.tsx                    Root-Layout ohne Sitzung (bestehend)
src/app/error.tsx, global-error.tsx   deutsche Fehlerseiten
src/app/_auth/require-role.ts         requireRole, requireApiRole (Next-Anbindung)
src/app/_auth/cookie.ts               Cookie setzen/löschen/lesen
src/app/_auth/abmelden.ts             Server Action abmelden
src/app/anmeldung/{page.tsx,actions.ts,form.tsx}
src/app/passwort-aendern/{page.tsx,actions.ts,form.tsx}
src/app/(geschuetzt)/layout.tsx       requireRole + Kopf
src/app/(geschuetzt)/page.tsx         Startseite (aus src/app/page.tsx verschoben)
src/app/(geschuetzt)/benutzer/{page.tsx,actions.ts,forms.tsx}
src/app/(geschuetzt)/keine-berechtigung/page.tsx
src/app/api/sitzung/route.ts
```

## Schnittstellen und Verträge

### Typen (`src/lib/auth/roles.ts`)
```ts
type Role = "admin" | "bearbeiter" | "lesen";
const ROLLEN_ALLE: readonly Role[] = ["admin", "bearbeiter", "lesen"];
const ROLLEN_ADMIN: readonly Role[] = ["admin"];
// Keine Konstante für "schreibende Rollen": dieses Feature hat außer der Benutzerverwaltung
// (nur Admin), dem Pflicht-Passwortwechsel und dem Abmelden keine ändernden Aktionen.
// Spätere Features legen ihre Rollenlisten selbst fest.
type SessionUser = { id: number; email: string; role: Role; mustChangePassword: boolean };
type AccessDecision =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "unauthenticated" | "password_change_required" | "forbidden" };
function authorize(user: SessionUser | null, allowed: readonly Role[],
  opts?: { allowPendingPasswordChange?: boolean }): AccessDecision;
```
Regeln von `authorize` (rein): `null` → `unauthenticated`; `mustChangePassword` und nicht `allowPendingPasswordChange` → `password_change_required`; Rolle nicht in `allowed` → `forbidden`; sonst `ok`.

### Validierung (`src/lib/auth/validation.ts`)
- `normalizeEmail(s: string): string`: `trim()` und `toLowerCase()`.
- `isValidEmail(s: string): boolean`: nach Normalisierung höchstens 254 Zeichen, Muster `^[^\s@]+@[^\s@]+\.[^\s@]+$`.
- `isPasswordLongEnough(pw: string): boolean`: mindestens 12 Unicode-Zeichen (Codepoints, `[...pw].length`). Kein Kürzen, kein Trimmen. Annahme: "Zeichen" heißt Unicode-Zeichen, nicht Bytes.
- `parseRole(s: unknown): Role | null`.

### Passwort (`src/lib/auth/password.ts`)
- `hashPassword(pw: string): Promise<string>` → `scrypt$32768$8$1$<salt>$<hash>` (ADR 0003).
- `verifyPassword(pw: string, stored: string): Promise<boolean>`; unbekanntes Format → `false` und Protokolleintrag ohne Passwort.
- `verifyDummy(pw: string): Promise<false>`: prüft gegen einen beim ersten Aufruf erzeugten Dummy-Hash, Ergebnis immer `false`.

### Sperre (`src/lib/auth/lockout.ts`)
```ts
type LockState = { failedAttempts: number; lockedUntil: Date | null };
function evaluateAttempt(state: LockState, passwordCorrect: boolean, now: Date):
  { allowed: boolean; next: LockState };
```
Konstanten `MAX_FEHLVERSUCHE = 5`, `SPERRDAUER_MS = 15 * 60 * 1000`.
- Gesperrt (`lockedUntil !== null && now < lockedUntil`): `allowed = false`, Zustand unverändert (Versuche während der Sperre zählen nicht und verlängern sie nicht).
- Nicht gesperrt, Passwort richtig: `allowed = true`, `{0, null}`.
- Nicht gesperrt, Passwort falsch: `failedAttempts + 1`; erreicht das 5, dann `{0, now + 15 min}`, sonst `{n + 1, null}`.

### Sitzungen (`src/lib/auth/session.ts`)
Konstante `SITZUNG_INAKTIV_MS = 8 * 60 * 60 * 1000`.
- `isSessionAlive(lastActivity: Date, now: Date): boolean` ⇔ `now - lastActivity < 8 h`.
- `isWellFormedToken(s: string): boolean`: genau 43 Zeichen base64url.
- `createSession(client, userId, now): Promise<string>`: Token erzeugen, Hash speichern, Token zurückgeben.
- `resolveSession(token: string | undefined, now: Date): Promise<SessionUser | null>`: Token fehlt oder ungültig geformt → `null` ohne Datenbankzugriff. Sonst Zeile mit Benutzer laden; Benutzer inaktiv oder Sitzung nicht mehr lebendig → Zeile löschen, `null`; sonst `last_activity = now` und Benutzer zurückgeben.
- `endSession(token: string | undefined): Promise<void>`: Zeile löschen, falls vorhanden; idempotent.

### Anmeldung (`src/lib/auth/login.ts`)
```ts
function login(email: string, password: string, now: Date):
  Promise<{ ok: true; token: string; mustChangePassword: boolean } | { ok: false }>;
// wirft DatabaseUnavailableError, wenn die Datenbank nicht erreichbar ist (REQ-001, 8)
```
Ablauf: (1) Typ und Leere prüfen, E-Mail normalisieren; (2) Benutzer per E-Mail lesen; (3) Passwort gegen dessen Hash prüfen, sonst `verifyDummy` (immer genau eine scrypt-Prüfung); (4) Benutzer fehlt oder inaktiv → `{ok:false}`; (5) Transaktion: `SELECT failed_attempts, locked_until, active … FOR UPDATE`, `evaluateAttempt`, Zustand schreiben, bei `allowed` und `active` Sitzung anlegen; (6) Ergebnis. Fehlschläge unterscheiden sich nach außen nicht.

### Zugriff (`src/lib/auth/access.ts`)
`checkAccess(token: string | undefined, now: Date, allowed: readonly Role[], opts?): Promise<AccessDecision>` = `authorize(await resolveSession(token, now), allowed, opts)`.

### Benutzerverwaltung (`src/lib/auth/users.ts`)
Jede Funktion prüft zuerst selbst `authorize(actor, ROLLEN_ADMIN)` und wirft sonst `ForbiddenError` (zweite serverseitige Linie, damit die Regel auch ohne Next-Anbindung gilt und mit echter Datenbank testbar ist).
```ts
type UserRow = { id: number; email: string; role: Role; active: boolean };
type Result = { ok: true } | { ok: false; fehler: string }; // fehler: Text aus messages.ts
listUsers(actor): Promise<UserRow[]>;
createUser(actor, input: { email: unknown; role: unknown; password: unknown }): Promise<Result>;
changeRole(actor, userId: number, role: unknown): Promise<Result>;
deactivateUser(actor, userId: number): Promise<Result>;
changeInitialPassword(user: SessionUser, newPassword: unknown): Promise<Result>;
```
- `createUser`: validieren; speichern mit `must_change_password = true`, `active = true`; Unique-Verletzung (`23505`) → "E-Mail bereits vergeben".
- `changeRole` / `deactivateUser`: Transaktion; `SELECT id FROM users WHERE role = 'admin' AND active ORDER BY id FOR UPDATE` (sperrt alle aktiven Admins, serialisiert konkurrierende Änderungen); würde die Änderung die Zahl aktiver Admins auf 0 senken → Ablehnung "Der letzte aktive Admin kann nicht deaktiviert oder herabgestuft werden." Deaktivieren setzt `active = false` und löscht alle Sitzungen des Benutzers in derselben Transaktion. Unbekannte `userId` → "Benutzer nicht gefunden". Bereits deaktiviertes Konto erneut deaktivieren → `ok` ohne Änderung.
- `changeInitialPassword`: nur wenn `user.mustChangePassword`, sonst Ablehnung; Länge prüfen; gegen den gespeicherten Hash prüfen (gleich → Ablehnung); neuen Hash speichern und `must_change_password = false`, bedingt `WHERE id = $1 AND must_change_password` (gleichzeitige Doppel-Absendung ändert höchstens einmal).

### Fehler der Datenbank (`src/lib/db/pool.ts`)
`DatabaseUnavailableError` (mit `cause` und Operationsname) für Verbindungsfehler und Abbrüche (`ECONNREFUSED`, `ENOTFOUND`, Zeitüberschreitung, SQLSTATE-Klassen `08`, `57P` und `55000` bei gesperrter Datenbank / `ALLOW_CONNECTIONS false`; `withTransaction` hängt einen `error`-Listener an die ausgeliehene Verbindung, damit ein Abbruch mitten in der Transaktion nicht den Prozess beendet). Andere Datenbankfehler werden mit Kontext weitergeworfen. Protokolliert wird ohne Abfrageparameter und ohne Passwortteil der `DATABASE_URL`.

### Start (`src/lib/startup.ts`)
```ts
function shouldRunStartup(env: Record<string, string | undefined>): boolean;
// wahr genau dann, wenn NEXT_RUNTIME === "nodejs" und NEXT_PHASE !== "phase-production-build"
type AdminConfig = { email: string; password: string };
function readAdminConfig(env: Record<string, string | undefined>):
  { ok: true; config: AdminConfig } | { ok: false; fehler: string[] };
function startup(env: Record<string, string | undefined>, opts?: { migrationsDir?: string }): Promise<void>; // wirft StartupError
```
- `DATABASE_URL` fehlt → `StartupError("Start abgebrochen: DATABASE_URL ist nicht gesetzt.")`.
- Eine Transaktion: `pg_advisory_xact_lock(<feste Konstante>)`, `migrate`, dann `SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`. Gibt es einen Admin: nichts lesen, nichts ändern (REQ-005, 2 und 3). Sonst `readAdminConfig`; Fehler → `StartupError` mit allen Fehlertexten; sonst Admin anlegen (`active`, `must_change_password = true`).
- `IPMS_COOKIE_SECURE=false` → Warnung im Protokoll.
- Fehlertexte (Protokoll, ohne Werte von Passwörtern):
  - "IPMS_ADMIN_EMAIL ist nicht gesetzt." / "IPMS_ADMIN_PASSWORD (Startpasswort) ist nicht gesetzt." (leer oder nur Leerzeichen bei der E-Mail gilt als nicht gesetzt; leeres Passwort gilt als nicht gesetzt)
  - "IPMS_ADMIN_EMAIL ist keine gültige E-Mail-Adresse."
  - "IPMS_ADMIN_PASSWORD (Startpasswort) ist kürzer als 12 Zeichen."
  - "IPMS_ADMIN_EMAIL ist bereits einem anderen Benutzer zugeordnet." (Unique-Verletzung beim Anlegen, REQ-005, 16)
  - Präfix jeweils "Start abgebrochen: ", mehrere Fehler in einer Meldung.

### Next-Anbindung (`src/app/_auth/require-role.ts`)
```ts
requireRole(allowed: readonly Role[], opts?: { allowPendingPasswordChange?: boolean }): Promise<SessionUser>;
requireApiRole(allowed: readonly Role[]): Promise<{ user: SessionUser } | { response: Response }>;
```
- `requireRole` (Seiten und Server Actions, als **erste** Anweisung): `unauthenticated` → `redirect('/anmeldung')`; `password_change_required` → `redirect('/passwort-aendern')`; `forbidden` → `redirect('/keine-berechtigung')`. Kein experimentelles `forbidden()`.
- `requireApiRole` (Route Handler): `unauthenticated` → `401 {"fehler":"Nicht angemeldet."}`; `password_change_required` → `403 {"fehler":"Passwortwechsel erforderlich."}`; `forbidden` → `403 {"fehler":"Keine Berechtigung."}`. Antworten mit `Cache-Control: no-store`.
- `DatabaseUnavailableError` wird von `requireRole` weitergeworfen (→ `error.tsx`), von `requireApiRole` als `503 {"fehler":"Dienst vorübergehend nicht verfügbar."}` beantwortet.
- Regel für alle Features: Jede `page.tsx`, jedes `layout.tsx` unter `src/app/(geschuetzt)`, jede Datei mit `"use server"` und jede `route.ts` unter `src/app` außer `src/app/anmeldung/**` ruft `requireRole` oder `requireApiRole` auf. Weitere Ausnahmen gibt es nicht. Ein Vertragstest prüft das (Dateisuche). `src/app/anmeldung/page.tsx` nutzt `checkAccess` nur für die Weiterleitung angemeldeter Benutzer.

### Cookie (`src/app/_auth/cookie.ts`)
`ipms_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` außer bei `IPMS_COOKIE_SECURE=false`, kein `Max-Age` (das Ende bestimmt der Server).

### HTTP-Vertrag `GET /api/sitzung`
| Fall | Status | Körper |
|---|---|---|
| angemeldet, kein ausstehender Wechsel | 200 | `{"email": string, "rolle": "admin"\|"bearbeiter"\|"lesen"}` |
| kein oder ungültiges Cookie, abgelaufene Sitzung | 401 | `{"fehler":"Nicht angemeldet."}` |
| Passwortwechsel ausstehend | 403 | `{"fehler":"Passwortwechsel erforderlich."}` |
| Datenbank nicht erreichbar | 503 | `{"fehler":"Dienst vorübergehend nicht verfügbar."}` |

### Server Actions (Formularfelder, Rückgabe `{ fehler?: string }`)
| Action | Felder | Prüfung | Erfolg |
|---|---|---|---|
| `anmelden` | `email`, `passwort` | öffentlich | vorhandene Sitzung zum mitgeschickten Cookie löschen (`endSession`), neues Cookie setzen, `redirect('/')` oder `redirect('/passwort-aendern')` |
| `abmelden` | – | `requireRole(ROLLEN_ALLE, {allowPendingPasswordChange: true})` | Sitzung löschen, Cookie löschen, `redirect('/anmeldung')` |
| `passwortAendern` | `neuesPasswort` | `requireRole(ROLLEN_ALLE, {allowPendingPasswordChange: true})` | `redirect('/')` |
| `benutzerAnlegen` | `email`, `rolle`, `startpasswort` | `requireRole(ROLLEN_ADMIN)` | `revalidatePath('/benutzer')` |
| `rolleAendern` | `benutzerId`, `rolle` | `requireRole(ROLLEN_ADMIN)` | `revalidatePath('/benutzer')` |
| `deaktivieren` | `benutzerId` | `requireRole(ROLLEN_ADMIN)` | `revalidatePath('/benutzer')` |

`benutzerId` wird als positive ganze Zahl geparst, sonst "Benutzer nicht gefunden".

### Meldungstexte (`src/lib/auth/messages.ts`, Art. 14)
- Anmeldung fehlgeschlagen (einheitlich für falsche E-Mail, falsches Passwort, deaktiviert, gesperrt): "Anmeldung fehlgeschlagen. E-Mail-Adresse oder Passwort ist falsch, oder die Anmeldung ist nach mehreren Fehlversuchen vorübergehend gesperrt."
- Technischer Fehler bei der Anmeldung: "Die Anmeldung ist derzeit nicht möglich. Bitte versuchen Sie es später erneut."
- `error.tsx` / `global-error.tsx`: "Der Dienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut." mit Schaltfläche "Erneut versuchen"; keine technischen Details.
- "Die E-Mail-Adresse ist ungültig." · "Diese E-Mail-Adresse ist bereits vergeben." · "Bitte eine gültige Rolle wählen." · "Das Passwort muss mindestens 12 Zeichen lang sein." · "Das neue Passwort muss sich vom bisherigen unterscheiden." · "Der letzte aktive Admin kann nicht deaktiviert oder herabgestuft werden." · "Benutzer nicht gefunden."

## Datenmodell
`db/migrations/0001_auth.sql`:
```sql
CREATE TABLE users (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,  -- passt verlustfrei in number
  email                text        NOT NULL,          -- normalisiert (trim, klein), von der Anwendung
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
  token_hash    bytea       PRIMARY KEY,             -- SHA-256 des Tokens
  user_id       integer     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL,
  last_activity timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);
```
`schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())` legt der Runner selbst an.

Invarianten: E-Mail eindeutig nach Normalisierung (REQ-004, 2); höchstens 4 gezählte Fehlversuche, beim fünften wird gesperrt und zurückgesetzt (REQ-001, 3); mindestens ein aktiver Admin, sobald einer existiert (REQ-004, 4, durch Anwendung unter Zeilensperre). Abgelaufene Sitzungen werden beim Auflösen gelöscht; zusätzlich löscht `login` bei Erfolg abgelaufene Sitzungen desselben Benutzers. Kein Hintergrundjob.

Konfiguration (Umgebung, nie im Repo): `DATABASE_URL` (Pflicht), `IPMS_ADMIN_EMAIL`, `IPMS_ADMIN_PASSWORD` (nur nötig, solange kein Admin existiert), `IPMS_COOKIE_SECURE` (optional, Standard `true`). Tests zusätzlich `IPMS_TEST_DATABASE_URL`.

## Fehlerbehandlung
| Fehlerfall | Erkennung | Reaktion | REQ |
|---|---|---|---|
| E-Mail oder Passwort falsch (auch unbekannte E-Mail) | Benutzer fehlt bzw. `verifyPassword` falsch; Dummy-Prüfung bei unbekannter E-Mail | einheitliche Meldung "Anmeldung fehlgeschlagen …"; bei bekanntem Konto Fehlversuch zählen | REQ-001, 2 |
| Fünfter Fehlversuch in Folge | `evaluateAttempt` erreicht 5 | `locked_until = now + 15 min`, Zähler 0, einheitliche Meldung | REQ-001, 3 |
| Anmeldung während der Sperre, auch mit korrektem Passwort | `now < locked_until` unter `FOR UPDATE` | ablehnen, einheitliche Meldung, Sperre nicht verlängern | REQ-001, 4 |
| Gleichzeitige Fehlversuche | `SELECT … FOR UPDATE` serialisiert | jeder Versuch genau einmal gezählt | REQ-001, 3 |
| Sitzung 8 h oder länger inaktiv | `isSessionAlive` falsch | Zeile löschen, wie nicht angemeldet: Seite → `/anmeldung`, API → 401 | REQ-001, 7 |
| Cookie fehlt, manipuliert oder unbekannt | `isWellFormedToken` falsch oder keine Zeile | wie nicht angemeldet, keine Fehlermeldung mit Details | REQ-002, 1 und 2 |
| Nicht angemeldeter Aufruf einer Seite | Proxy (kein Cookie) bzw. `requireRole` | `redirect('/anmeldung')` | REQ-002, 1 |
| Nicht angemeldeter Aufruf einer Datenschnittstelle | Proxy bzw. `requireApiRole` | `401 {"fehler":"Nicht angemeldet."}` | REQ-002, 2 |
| Rolle Lesen ruft ändernde Aktion (in diesem Feature: Benutzerverwaltung; erlaubt bleiben Pflicht-Passwortwechsel und Abmelden) | `authorize(…, ROLLEN_ADMIN)` → `forbidden` | Seite/Action → `/keine-berechtigung`, lib wirft `ForbiddenError`; nichts geändert | REQ-003, 1 und 3 |
| Rolle Bearbeiter ruft Benutzerverwaltung | `authorize(…, ROLLEN_ADMIN)` → `forbidden` | wie oben | REQ-003, 2 und 3 |
| E-Mail beim Anlegen bereits vergeben (auch gleichzeitig, auch andere Groß-/Kleinschreibung) | Normalisierung + Unique-Index, Fehlercode `23505` | "Diese E-Mail-Adresse ist bereits vergeben.", nichts gespeichert | REQ-004, 2 |
| Ungültige E-Mail oder Rolle beim Anlegen/Ändern | `isValidEmail` / `parseRole` | "Die E-Mail-Adresse ist ungültig." bzw. "Bitte eine gültige Rolle wählen.", nichts gespeichert | REQ-004, 8 |
| Startpasswort kürzer als 12 Zeichen | `isPasswordLongEnough` | "Das Passwort muss mindestens 12 Zeichen lang sein.", nichts gespeichert | REQ-004, 3 |
| Letzten aktiven Admin deaktivieren oder herabstufen (auch sich selbst, auch zwei Admins gleichzeitig gegenseitig) | Zählung unter `FOR UPDATE` auf alle aktiven Admins | Ablehnung mit Meldung, nichts geändert | REQ-004, 4 |
| Unbekannte oder ungültige `benutzerId` | Parse-Fehler oder 0 Zeilen | "Benutzer nicht gefunden.", nichts geändert | REQ-004, 8 |
| Anmeldung mit deaktiviertem Konto | `active = false` | einheitliche Meldung, Fehlversuch nicht gezählt | REQ-004, 6 |
| Anmeldung läuft gleichzeitig mit Deaktivierung | Login-Transaktion prüft `active` unter `FOR UPDATE`; `resolveSession` prüft `active` | keine gültige Sitzung für deaktiviertes Konto | REQ-004, 5 und 6 |
| Start ohne Admin, E-Mail oder Startpasswort fehlt | `readAdminConfig` | Abbruch, Meldung nennt den fehlenden Wert (beide, wenn beide fehlen), Exit-Code 1 | REQ-005, 4 |
| Start ohne Admin, E-Mail ungültig | `isValidEmail` | Abbruch, Meldung nennt die E-Mail als ungültig (ohne den Wert) | REQ-005, 5 |
| Start ohne Admin, Startpasswort zu kurz | `isPasswordLongEnough` | Abbruch, Meldung nennt das Startpasswort als zu kurz | REQ-005, 6 |
| Passwort in Meldung oder Protokoll | – (Vorbeugung) | Texte sind feste Konstanten ohne Werte; Fehler aus `pg` werden ohne Parameter protokolliert | REQ-005, 7 |
| Mehrere gleichzeitige Starts | `pg_advisory_xact_lock` um Migration und Admin-Prüfung | höchstens ein erster Admin; die anderen sehen ihn und ändern nichts | REQ-005, 8 |
| Start ohne Admin, konfigurierte E-Mail gehört bereits einem anderen Benutzer | Unique-Verletzung (`23505`) | Abbruch "Start abgebrochen: IPMS_ADMIN_EMAIL ist bereits einem anderen Benutzer zugeordnet.", Rollback, Exit-Code 1 | REQ-005, 16 |
| `DATABASE_URL` fehlt oder Datenbank beim Start nicht erreichbar, Migration schlägt fehl | Exception aus `pg` / `migrate` | Abbruch mit Meldung und Ursache (ohne Zugangsdaten aus der URL), Exit-Code 1, Rollback | REQ-005 |
| `next build` lädt `instrumentation.ts` | `shouldRunStartup` falsch bei `NEXT_PHASE === 'phase-production-build'` | Start-Logik wird übersprungen, kein Abbruch, kein DB-Zugriff | REQ-005, 1 bis 8 |
| Ausstehender Passwortwechsel, Aufruf einer anderen geschützten Seite | `authorize` → `password_change_required` (Layout und Seite) | `redirect('/passwort-aendern')`; `abmelden` bleibt erlaubt | REQ-005, 10 |
| Ausstehender Passwortwechsel, Aufruf einer Datenschnittstelle | `requireApiRole` | `403 {"fehler":"Passwortwechsel erforderlich."}` | REQ-005, 11 |
| Neues Passwort zu kurz | `isPasswordLongEnough` | Meldung, Pflicht bleibt | REQ-005, 13 |
| Neues Passwort gleich dem bisherigen | `verifyPassword(neu, alterHash)` | Meldung, Pflicht bleibt | REQ-005, 14 |
| Abmelden und erneut anmelden mit ausstehendem Wechsel | `must_change_password` in der Datenbank, nicht in der Sitzung | erneut zu `/passwort-aendern` | REQ-005, 15 |
| `/passwort-aendern` ohne ausstehenden Wechsel (freiwilliger Wechsel ist ausgeschlossen) | `user.mustChangePassword` falsch | Seite → `redirect('/')`, Action lehnt ab | REQ-005 |
| Datenbank im Betrieb nicht erreichbar | `DatabaseUnavailableError` | nie als angemeldet werten (fail closed); Anmeldung: Meldung "derzeit nicht möglich"; Seiten und Actions: deutsche Fehlerseite `error.tsx`/`global-error.tsx`; API: 503; Rollback, nichts geändert; Protokoll mit Kontext (Operation, Fehlercode), ohne Passwörter und Tokens | REQ-001, 8 |
| Angemeldeter Benutzer ruft `/anmeldung` auf | `checkAccess` liefert `ok` bzw. `password_change_required` | Weiterleitung nach `/` bzw. `/passwort-aendern` | REQ-001, 1; REQ-005, 10 |
| Server Action von fremder Herkunft (CSRF) | Next.js vergleicht `Origin` mit `Host`; `SameSite=Lax` | Anfrage abgebrochen, nichts geändert | REQ-003, 3 |
| Formularfeld fehlt oder ist kein String | Typprüfung `typeof === "string"` | wie ungültige Eingabe der jeweiligen Aktion | alle |

## Sicherheit
**Vertrauensgrenzen:** Browser ↔ Server (alle Formularfelder, Cookie, Pfade, Header), Umgebung ↔ Prozess (Konfiguration, vertrauenswürdig, aber validiert), Server ↔ PostgreSQL (vertrauenswürdig, nur lokal bzw. im internen Netz).

**Schützenswert:** Passwörter (nur scrypt-Hash mit Salt, Art. 11), Sitzungs-Tokens (nur SHA-256 in der DB), Startpasswort in der Umgebung, Existenz von Konten (E-Mail-Adressen der Kanzlei).

| Bedrohung | Gegenmaßnahme | Restrisiko |
|---|---|---|
| Passwort raten (Online) gegen ein Konto | Sperre nach 5 Fehlversuchen für 15 min (REQ-001) | Breites Raten über viele Konten (Password Spraying) wird nicht pro Quelle begrenzt; kein IP-Limit, nicht in der Spec |
| Benutzer-Enumeration über Meldung oder Antwortzeit | einheitliche Meldung für alle Fehlschläge inkl. Sperre und Deaktivierung; genau eine scrypt-Prüfung pro Versuch (Dummy-Hash) | Unterschiede im Millisekundenbereich durch zusätzliche DB-Schreibvorgänge bei bekannten Konten |
| Missbrauch der Sperre (fremdes Konto absichtlich sperren) | Sperre endet nach 15 min von selbst | Ein Angreifer mit bekannter E-Mail kann ein Konto wiederholt sperren (Spec-Vorgabe) |
| Diebstahl der Passwort-Datenbank | scrypt (N=2^15, r=8, p=1), Salt pro Passwort | Schwache Passwörter bleiben angreifbar; nur Mindestlänge vorgegeben |
| Diebstahl der Sitzungstabelle | nur Token-Hashes gespeichert | – |
| Sitzungsdiebstahl über XSS | `HttpOnly`; React escapet Ausgaben; kein `dangerouslySetInnerHTML` | – |
| Sitzung abhören | `Secure` als Standard | Bei `IPMS_COOKIE_SECURE=false` (nur lokal) unverschlüsselt; Warnung beim Start |
| Sitzung fixieren | Token wird nur bei erfolgreicher Anmeldung vom Server erzeugt; bestehendes Cookie wird ersetzt und die alte Sitzung gelöscht | – |
| Token raten | 256 Bit Zufall | – |
| CSRF (inkl. Login-CSRF) | ändernde Vorgänge nur als Server Actions (POST, `Origin`/`Host`-Prüfung durch Next.js), `SameSite=Lax`; GET ändert nichts außer `last_activity`; Abmelden per POST | künftige ändernde Route Handler müssen `Origin` selbst prüfen |
| Origin-Prüfung ausgehebelt durch falsche Host-Header hinter einem Reverse Proxy (Next.js vertraut `Host` bzw. `X-Forwarded-Host`) | **Betriebsregel:** Der Reverse Proxy setzt `Host` und `X-Forwarded-Host` selbst auf den öffentlichen Hostnamen und überschreibt vom Client gesendete Werte; die Anwendung ist nur über den Proxy erreichbar. `serverActions.allowedOrigins` bleibt leer. Regel in die Betriebsdoku (README) | Bei direkt erreichbarer Anwendung oder falsch konfiguriertem Proxy schützt nur noch `SameSite=Lax`; Subdomains derselben Site gelten als "same-site" |
| Clickjacking der Anmeldeseite | Header `Content-Security-Policy: frame-ancestors 'none'` und `X-Frame-Options: DENY` über `headers()` in `next.config.ts` | – |
| Umgehung der Prüfung über Proxy-Matcher, Layout bei Client-Navigation oder direkt aufgerufene Server Action | verbindliche Prüfung in jeder Seite, jedem geschützten Layout, jeder Action und Route (`requireRole`), zusätzlich Rollenprüfung in `src/lib/auth/users.ts`; Vertragstest auf Aufruf in allen Dateien ohne Ausnahmen außer `/anmeldung` | – |
| Ausfall der Datenbank als Hintertür | jeder DB-Fehler führt zu Verweigerung (fail closed), nie zu "angemeldet" | – |
| Rechteausweitung über manipulierte Formularfelder (`rolle`, `benutzerId`) | `parseRole` gegen feste Liste, `benutzerId` als positive Ganzzahl, DB-`CHECK` auf Rolle; Rolle des Handelnden immer aus der DB, nie aus dem Formular | – |
| Aussperren aller Admins | Regel "letzter aktiver Admin" unter Zeilensperre | Admin kann sich mit vergessenem Passwort aussperren; kein Zurücksetzen in der Spec |
| SQL-Injection | ausschließlich parametrisierte Abfragen | – |
| Startpasswort in Protokollen | feste Meldungstexte, Eigenschaftstest auf Nichtvorkommen; `pg`-Fehler ohne Parameter, `DATABASE_URL` ohne Passwortteil protokolliert | Startpasswort bleibt in der Umgebung lesbar, bis der Betreiber es entfernt (nach erstem Start nicht mehr nötig) |
| Ressourcenerschöpfung durch viele Anmeldeversuche (scrypt 32 MiB, ~100 ms) | Body-Limit der Server Actions (1 MB Standard) | Kein Limit gleichzeitiger Anmeldungen; für Teamgröße akzeptiert |
| Wettlauf beim ersten Start | Advisory Lock in einer Transaktion | – |

## Test-Eigenschaften
Mit fast-check; teure Eigenschaften (scrypt, Datenbank) mit kleiner `numRuns` (10 bis 25), reine Funktionen mit Standardanzahl.
- **E1 (REQ-003, 1 bis 3):** Für jeden Benutzer (oder `null`), jede Rollenliste und jede Option gilt: `authorize` liefert genau dann `ok`, wenn ein Benutzer vorhanden ist, kein ausstehender Wechsel blockiert und seine Rolle in der Liste steht. Insbesondere gilt für jeden Benutzer mit Rolle `lesen` oder `bearbeiter`: nie `ok` für `ROLLEN_ADMIN`.
- **E2 (REQ-001, 3 und 4):** Für jede Folge von Versuchen (richtig/falsch) mit nicht fallenden Zeitpunkten stimmt `evaluateAttempt` mit einem einfachen Referenzmodell überein: Ein Versuch ist genau dann erlaubt, wenn das Passwort richtig ist und seit dem letzten fünften Fehlversuch in Folge mindestens 15 Minuten vergangen sind. `failedAttempts` liegt immer zwischen 0 und 4.
- **E3 (REQ-001, 6 und 7):** Für alle Zeitpunkte `a ≤ b` gilt `isSessionAlive(a, b)` genau dann, wenn `b - a < 8 h`; an der Grenze `b - a = 8 h` ist die Sitzung beendet.
- **E4 (REQ-004, 3; REQ-005, 6 und 13):** Für jeden String gilt `isPasswordLongEnough(s)` genau dann, wenn er mindestens 12 Codepoints hat, auch mit Emoji und kombinierenden Zeichen.
- **E5 (Art. 11):** Für jedes Passwort `p` gilt `verifyPassword(p, await hashPassword(p))`; für jedes `q ≠ p` gilt es nicht; zwei Hashes desselben Passworts sind verschieden (Salt).
- **E6 (REQ-005, 7):** Für jede Umgebung und jedes nicht leere Startpasswort, das nicht zufällig Teil der festen Meldungstexte ist, enthält keine Meldung von `readAdminConfig` und von `startup` (inkl. Protokollausgaben) das Passwort.
- **E7 (REQ-004, 2):** `normalizeEmail` ist idempotent; für jede gültige E-Mail scheitert ein zweites Anlegen mit beliebiger Groß-/Kleinschreibung und umgebenden Leerzeichen (gegen echte DB, kleine `numRuns`).
- **E8 (REQ-004, 4):** Für jede Folge von Rollenänderungen und Deaktivierungen durch Admins gilt danach: Es gibt mindestens einen aktiven Admin (gegen echte DB, kleine `numRuns`).
**Überschneidung mit REQ-090 (Feature quality, draft):** REQ-090, 2 verlangt, dass bei protokollierten Anmeldefehlern kein Passwort im Protokoll steht. E6 deckt nur den Start ab. Für die Anmeldung gilt dieselbe Regel: `login`, `verifyPassword` (unbekanntes Hash-Format) und die Behandlung von Datenbankfehlern protokollieren nur Operation, Fehlercode und Benutzer-ID, nie Passwort, Token oder Abfrageparameter. Die Integrationstests der Anmeldung fangen die Konsole ab und prüfen das (tasks.md T5, T10). Die Tests nennen REQ-001; wird REQ-090 freigegeben, kommen dessen ID in diese Tests und das Kriterium gilt als dort umgesetzt.

- **E9 (REQ-005, 1 bis 8):** Für jede Umgebung gilt `shouldRunStartup(env)` genau dann, wenn `NEXT_RUNTIME === "nodejs"` und `NEXT_PHASE !== "phase-production-build"`.

**Abdeckung REQ-003, 1:** In diesem Feature gibt es für die Rolle Lesen außer Pflicht-Passwortwechsel und Abmelden nur ändernde Aktionen der Benutzerverwaltung. Die Ablehnung ist deshalb durch den Vertragstest (jede Action ruft `requireRole`) und den Integrationstest der Benutzerverwaltung mit Handelndem `lesen` vollständig belegt; eine zusätzliche Aussage über fehlende Bedienelemente in der Oberfläche wird nicht getestet, weil die Spec sie nicht fordert.

## Testaufbau
- **Vitest** (`make test`): `tests/contract/**`, `tests/integration/**`, `tests/unit/**`. `vitest.config.ts` bekommt diese Muster und ein `globalSetup` (`tests/support/db-global-setup.ts`: Vorlagen-DB `ipms_t_<lauf>` mit Migrationen anlegen, am Ende löschen); `tests/support/db.ts` erzeugt pro Datei eine eigene DB aus der Vorlage und setzt `DATABASE_URL` vor dem ersten Pool-Zugriff. Integrationstests nutzen keine Mocks (Art. 6); die Uhr wird über `now` gesteuert.
- **Playwright** (`make acceptance`): `webServer.command` legt vorher die Datenbank `ipms_e2e` frisch an (`tests/acceptance/support/prepare-db.mjs`), `webServer.env` setzt `DATABASE_URL`, `IPMS_ADMIN_EMAIL`, `IPMS_ADMIN_PASSWORD` (feste Testwerte, kein Geheimnis). `workers: 1`, weil alle Tests eine Datenbank teilen; Hilfsfunktionen in `tests/acceptance/support/db.ts` legen Benutzer direkt an und setzen `last_activity` zurück. Der bestehende Test `start.spec.ts` meldet sich künftig vorher an (Verhalten der Startseite ändert sich durch REQ-002, keine Abschwächung).
- **Cookie-Vertrag über den Browser:** Der HTTP- und Cookie-Vertrag (T3) läuft über den Browser-Kontext (`page.request` bzw. `context.request`), nicht über das eigenständige `request`-Fixture, damit das Secure-Cookie genau so mitgeschickt wird wie im Browser. Nimmt Chromium das Secure-Cookie über `http://127.0.0.1` nicht an, wechselt `baseURL` auf `http://localhost:3100`; `Secure` wird dafür nicht abgeschaltet.
- **Startabbruch (echter Prozess):** Ein Akzeptanztest startet nach dem Build einen zweiten Server (`npm run start`, eigener Port, eigene leere Datenbank) als Kindprozess mit fehlender bzw. ungültiger Admin-Konfiguration und prüft: Exit-Code ≠ 0 innerhalb einer Frist, `stderr` enthält den erwarteten Text, das Startpasswort kommt in `stdout`/`stderr` nicht vor.
- **Datenbank nicht erreichbar (echter Ausfall):** Ein Akzeptanztest startet einen zweiten Server gegen eine eigene Datenbank, meldet einen Benutzer an und sperrt dann neue Verbindungen (`ALTER DATABASE … ALLOW_CONNECTIONS false`, bestehende Verbindungen mit `pg_terminate_backend` beenden). Erwartet: geschützte Seite zeigt die deutsche Fehlerseite, Anmeldung zeigt "derzeit nicht möglich", `GET /api/sitzung` liefert 503; nach Freigabe der Datenbank ist nichts verändert. Integrationstests prüfen dasselbe auf Ebene `src/lib` mit einem Pool gegen einen geschlossenen Port.
- **Makefile:** neues Target `db-up`; `test` und `acceptance` bekommen den Standardwert `IPMS_TEST_DATABASE_URL ?= postgres://postgres@127.0.0.1:5432/postgres` (per `export`).
- **CI (nur ergänzen, nicht in diesem Schritt ändern):** im Job `check` ein Service `postgres` (`postgres:17`, `POSTGRES_HOST_AUTH_METHOD: trust`, Port 5432, Healthcheck `pg_isready`) und `env: IPMS_TEST_DATABASE_URL: postgres://postgres@127.0.0.1:5432/postgres`.

## Verfassungs-Check
- [x] Einfachheit (Art. 7): eine neue Abhängigkeit (`pg`, `@types/pg`) mit ADR 0002; kein ORM, keine Auth-Bibliothek (ADR 0003); drei kleine Hilfsfunktionen, jede mit Grund: `withTransaction` (BEGIN/COMMIT/ROLLBACK und Freigabe der Verbindung an einer Stelle), `checkAccess` (verbindet `resolveSession` und `authorize`, damit die gesamte Zugriffsentscheidung ohne Next.js gegen die echte Datenbank testbar ist) und `requireRole`/`requireApiRole` (die zentrale serverseitige Prüfung nach Art. 11, übersetzt die Entscheidung in Umleitung bzw. HTTP-Status). Proxy, Cookies und Umleitungen nutzen die Next.js-Funktionen direkt, ohne sie zu umhüllen.
- [x] Echt vor Attrappe (Art. 6): alle Integrations- und Akzeptanztests gegen echtes PostgreSQL und echtes scrypt; Uhr per Parameter statt Mock; keine Mocks.
- [x] Sicher als Standard (Art. 8): Bedrohungsbetrachtung oben; Eingaben an der Grenze validiert; keine Secrets im Repo (`.env.example` nur Platzhalter, CI ohne Passwort).
- [x] Ehrlich scheitern (Art. 9): jedes FALLS-Kriterium hat eine Zeile; Start bricht mit benannter Ursache ab; DB-Fehler werden mit Kontext protokolliert, nie als Anmeldung gewertet.
- [x] Vertraulichkeit (Art. 11): Prüfung serverseitig in jeder Seite, Action und Route; Passwörter nur gehasht mit Salt.
- [x] Nachvollziehbarkeit (Art. 12): Benutzerverwaltung ist keine Änderung an Akten, Fristen, Beteiligten oder Dokumenten und fällt damit nicht unter Art. 12; sie wird trotzdem protokolliert, aber nicht in diesem Design: Protokollierung von Anmeldeereignissen (REQ-013, REQ-103) und von Änderungen an Benutzerkonten (REQ-102) folgt mit dem Feature Audit-Log.
- [x] Deutsche Oberfläche (Art. 14): alle Texte in `messages.ts` und den Seiten auf Deutsch.
- [x] Prüfungen nicht abgeschwächt (Art. 10): Tests brauchen künftig eine DB und schlagen ohne sie fehl, statt übersprungen zu werden.

## Abweichungen
Keine.

## Offene Fragen
Keine. Die früheren Fragen sind entschieden (siehe "Entscheidungen aus der Analyse") bzw. in spec.md unter "Nicht Teil dieses Features" eingetragen (Bestätigungsfeld, Reaktivieren).
