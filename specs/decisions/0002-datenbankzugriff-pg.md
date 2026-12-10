# 0002: Datenbankzugriff mit `pg` und SQL-Migrationsdateien

- Status: akzeptiert
- Datum: 2026-12-10
- Betrifft: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005 (und alle späteren Features mit Daten)

## Kontext
ADR 0001 legt PostgreSQL fest und verschiebt die Wahl der Datenbank-Bibliothek auf das erste Feature (`auth`). Gebraucht werden: Verbindungspool, Transaktionen, Zeilensperren (`SELECT … FOR UPDATE`), Advisory Locks für den gleichzeitigen Start (REQ-005, Kriterium 8) und ein reproduzierbares Schema mit Migrationen. Tests laufen gegen eine echte Datenbank (Verfassung Art. 6). Die Verfassung verlangt die einfachste Lösung und für jede Abhängigkeit ein ADR (Art. 7).

Betrachtete Optionen:
1. **`pg` (node-postgres) direkt, SQL von Hand, Migrationen als `.sql`-Dateien mit kleinem eigenen Runner.**
2. ORM (Prisma, Drizzle, TypeORM): Schema-DSL, Codegenerator bzw. eigene Laufzeit, Migrationswerkzeug. Mehr Abhängigkeiten, zusätzliche Abstraktion über SQL; Sperren und Advisory Locks trotzdem als Roh-SQL.
3. Query-Builder (Kysely, Knex): typisierte Abfragen, aber eine weitere Schicht und eigenes Migrationsformat.
4. `postgres` (porsager): vergleichbar schlank wie `pg`, aber weniger verbreitet; `pg` steht bereits in der Liste der Pakete, die Next.js serverseitig automatisch extern lädt (`serverExternalPackages`), braucht also keine Build-Konfiguration.

## Entscheidung
- Laufzeit-Abhängigkeit `pg`, Entwicklungs-Abhängigkeit `@types/pg`. Keine weitere Bibliothek.
- SQL wird direkt mit Parametern (`$1`, `$2`, …) geschrieben, nie per String-Verkettung mit Eingaben.
- Ein Pool pro Prozess, lazy aus `DATABASE_URL` erzeugt (`src/lib/db/pool.ts`), plus eine Hilfsfunktion `withTransaction(fn)` für `BEGIN`/`COMMIT`/`ROLLBACK` und sicheres Freigeben der Verbindung. Sonst keine Hülle um `pg`.
- Migrationen liegen als nummerierte Dateien in `db/migrations/NNNN_<name>.sql`. Ein Runner (`src/lib/db/migrate.ts`, wenige Zeilen) wendet beim Start fehlende Dateien in Namensreihenfolge an und vermerkt sie in `schema_migrations`. Er läuft in einer Transaktion unter einem Advisory Lock, damit gleichzeitige Starts sich nicht stören. Angewandte Migrationen werden nie geändert, nur durch neue ergänzt. Keine Down-Migrationen.
- Für das `standalone`-Artefakt wird `db/migrations/**` per `outputFileTracingIncludes` in `next.config.ts` mitgenommen.
- Lokale Datenbank: `docker-compose.yml` mit `postgres:17`, Port nur an `127.0.0.1` gebunden, nur für Entwicklung und Tests. Make-Target `db-up` startet sie (`docker compose up -d --wait db`).
- Tests: Ein globales Setup erzeugt pro Testlauf eine Vorlagen-Datenbank mit allen Migrationen; jede Testdatei bekommt daraus eine eigene Datenbank (`CREATE DATABASE … TEMPLATE …`), die am Ende gelöscht wird. Verbindung zum Server über `IPMS_TEST_DATABASE_URL` (Benutzer mit CREATEDB). Ist der Server nicht erreichbar, schlagen die Tests mit klarer Meldung fehl; sie werden nicht übersprungen (Art. 10).
- CI: Der Job "Lint, tests, acceptance, build" bekommt einen `services: postgres`-Container (`postgres:17`, Healthcheck, `POSTGRES_HOST_AUTH_METHOD: trust`, nur im kurzlebigen CI-Container) und `IPMS_TEST_DATABASE_URL` als Umgebungsvariable. Kein Passwort im Repository.

## Konsequenzen
- Eine kleine, verbreitete Abhängigkeit; SQL ist sichtbar und reviewbar, Sperren und Advisory Locks sind direkt nutzbar.
- Keine generierten Typen: Ergebniszeilen werden an der Grenze von Hand in TypeScript-Typen übersetzt. Fehler in Spaltennamen fallen erst in Integrationstests auf, die deshalb Pflicht sind (gegen echte Datenbank).
- Migrationsrunner ist eigener Code und muss getestet werden (Coverage `src/lib/**`).
- `make test` und `make acceptance` brauchen ab jetzt einen laufenden PostgreSQL (lokal `make db-up`, in CI als Service).
- Wechsel auf einen Query-Builder später möglich, da SQL an wenigen Stellen in `src/lib/**` gebündelt ist.
