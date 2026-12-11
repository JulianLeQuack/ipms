# Design: Betrieb im Container

Umsetzt: REQ-100, REQ-101 (Entscheidung: ADR 0004)

## Ansatz
- `Dockerfile` mehrstufig auf `node:22-alpine`: `deps` (`npm ci`), `build` (`npm run build`, Next `output: "standalone"`), `runner` (nur `.next/standalone` und `.next/static`, `USER node`, `node server.js`).
- `docker-compose.yml`: Dienst `db` (unverändert, auch für Entwicklung und Tests) und neuer Dienst `app`, der auf `db` (healthy) wartet. `DATABASE_URL` zeigt fest auf `db`; Admin-Variablen kommen aus der lokalen `.env` (Compose liest sie automatisch zur Interpolation), ohne Vorgabewert.
- Makefile: `up` (prüft Docker und `.env`, dann `docker compose up -d --build --wait`), `down`, `docker-smoke` (Test gegen echte Container, läuft in CI als eigener Job, nicht in `make check`, weil es Docker und Zeit braucht).
- Migrationen laufen weiter beim Start der App unter Advisory Lock (ADR 0002). Das Standalone-`server.js` setzt `NEXT_RUNTIME` nicht (nur `next start` tut das); das Image setzt `NEXT_RUNTIME=nodejs`, sonst liefe der Start-Hook (`src/instrumentation.ts`) nie und es gäbe weder Schema noch Admin. Der Smoke-Test prüft das.

## Schnittstellen und Verträge
- Port 3000 des Containers, auf dem Host nur `127.0.0.1:3000`.
- Healthcheck: HTTP-GET `/anmeldung` im Container muss 200 liefern.
- Umgebungsvariablen: `IPMS_ADMIN_EMAIL`, `IPMS_ADMIN_PASSWORD`, `IPMS_COOKIE_SECURE` (Voreinstellung im Compose `false`, weil lokal nur HTTP).

## Datenmodell
Datenbank `ipms` (REQ-100.2, per `POSTGRES_DB`). Benanntes Volume `ipms-db` hält die Daten (REQ-100.3).

## Fehlerbehandlung
| Fehlerfall | Erkennung | Reaktion | REQ |
|---|---|---|---|
| `.env` fehlt | `test -f .env` im Target | deutsche Meldung, Exit 1, nichts gestartet | REQ-100.4 |
| Docker fehlt | `command -v docker` | deutsche Meldung, Exit 1 | REQ-100.5 |
| Startpasswort fehlt | App bricht ab (REQ-005) | Container beendet sich, `docker compose logs app` zeigt die Meldung, `up --wait` meldet Fehler | REQ-100.6 |
| App antwortet nicht | Healthcheck | Status unhealthy | REQ-101.4 |

## Sicherheit
- Keine Geheimnisse im Repo: `.env` ist in `.gitignore` und `.dockerignore`; im Compose stehen nur `${…}`-Verweise.
- Image läuft als `node` (nicht root), enthält nur das Standalone-Artefakt.
- Datenbank im Compose mit `trust`-Authentifizierung ohne Passwort (wie ADR 0002), deshalb Port nur auf 127.0.0.1 und kein Einsatz im Netz. Ein Betrieb mit Passwort und Secrets gehört zu ADR 0004 "Später".
- Cookie `Secure` ist im lokalen Compose aus (reines HTTP); hinter TLS auf `true` setzen.

## Test-Eigenschaften
- REQ-100/101: statische Tests (`tests/unit/container.test.ts`) prüfen Dockerfile, Compose, `.dockerignore`, Makefile-Verhalten ohne `.env`.
- REQ-100/101: `tests/container/smoke.sh` baut das Image, startet echt, prüft Anmeldeseite, Nicht-Root, Datenerhalt nach Neustart und Abbruch ohne Passwort.

## Verfassungs-Check
- [x] Einfachheit (Art. 7): keine neue Abhängigkeit im Code
- [x] Echt vor Attrappe (Art. 6): Smoke-Test mit echten Containern
- [x] Sicher als Standard (Art. 8): Bedrohungsbetrachtung oben
- [x] Ehrlich scheitern (Art. 9): Fehlerfälle oben vollständig

## Abweichungen
Keine.
