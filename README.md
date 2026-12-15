# IPMS

IP-Management-System zur Verwaltung von Schutzrechten (Patente, Marken, Gebrauchsmuster, Designs).

## Mit Docker starten (ein Befehl)
Der einfachste Weg: Anwendung und Datenbank laufen in Containern, Node.js und PostgreSQL müssen nicht installiert sein.

1. Docker installieren, falls `docker --version` fehlt. Auf dem Mac: [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) installieren und einmal starten.
2. Konfiguration anlegen (die Datei `.env` ist nicht im Repository):
   ```bash
   cp .env.example .env
   ```
   In `.env` mindestens `IPMS_ADMIN_PASSWORD` setzen (mindestens 12 Zeichen) und bei Bedarf `IPMS_ADMIN_EMAIL`. `DATABASE_URL` wird im Container automatisch gesetzt und aus `.env` nicht gelesen.
3. Starten:
   ```bash
   make up
   ```
4. http://localhost:3000/anmeldung öffnen und mit der Admin-E-Mail und dem Startpasswort anmelden. Das Passwort muss bei der ersten Anmeldung geändert werden.

Beenden mit `make down` (Datenbank und hochgeladene Dokumente bleiben in Docker-Volumes erhalten; Backup liegt beim Betreiber). Logs: `docker compose logs app`. Startet die App nicht, steht der Grund dort, etwa ein fehlendes Startpasswort. Das Compose-Setup ist für lokalen Einsatz gedacht: beide Ports sind nur an `127.0.0.1` gebunden, die Datenbank hat kein Passwort. Hintergrund: ADR 0004.

Der Container-Test `make docker-smoke` baut und startet alles echt (braucht Docker, läuft in CI als eigener Job).

## Voraussetzungen für die Entwicklung ohne Container
- Node.js 22
- PostgreSQL 17, entweder per Docker oder direkt installiert (siehe Schritt 2)
- `make` (die mit macOS gelieferte Version reicht)

## Lokal starten

### 1. Abhängigkeiten installieren
```bash
make setup
```

### 2. Datenbank starten
**Variante A, mit Docker** (PostgreSQL per Docker Compose, nur auf 127.0.0.1; legt die Datenbank `ipms` an):
```bash
make db-up
```

**Variante B, macOS ohne Docker** (Homebrew):
```bash
brew install postgresql@17
brew services start postgresql@17
/opt/homebrew/opt/postgresql@17/bin/createdb ipms
```

Meldet `make db-up` `docker: command not found`, ist Docker nicht installiert: Variante B nutzen.

Wurde die Datenbank früher mit `make db-up` angelegt und fehlt `ipms`: `docker compose exec db createdb -U postgres ipms`.

### 3. Umgebungsvariablen setzen
```bash
cp .env.example .env
```
In `.env` eintragen:
- `DATABASE_URL`: bei Variante A unverändert lassen. Bei Variante B ist der Datenbankbenutzer dein macOS-Benutzername (Ausgabe von `whoami`): `postgres://<benutzername>@127.0.0.1:5432/ipms`
- `IPMS_ADMIN_EMAIL` und `IPMS_ADMIN_PASSWORD` (mindestens 12 Zeichen): nur beim allerersten Start nötig, solange es noch keinen Admin gibt
- `IPMS_COOKIE_SECURE=false`: für lokales HTTP ohne TLS (nur Entwicklung)

### 4. App starten
```bash
npm run dev -- -H 127.0.0.1
```
Dann http://localhost:3000/anmeldung öffnen. Der erste Admin muss das Passwort bei der ersten Anmeldung ändern.

## Tests
`make test` braucht eine laufende Datenbank. Bei Variante B den Benutzernamen mitgeben:
```bash
make test IPMS_TEST_DATABASE_URL="postgres://$(whoami)@127.0.0.1:5432/postgres"
```

## Betrieb
Nach `make build` startet `npm start` die App. Betrieb hinter einem Reverse Proxy: Der Proxy muss `Host` und `X-Forwarded-Host` selbst setzen, und die App darf nur über ihn erreichbar sein.

## Protokoll (Audit-Log)
Admins sehen unter `/protokoll` das Gesamtprotokoll. Einträge der Tabelle `audit_log` lassen sich nicht ändern oder löschen; ein Datenbank-Trigger lehnt `UPDATE`, `DELETE` und `TRUNCATE` ab, auch `TRUNCATE … CASCADE` auf `users`. Hintergrund: `specs/decisions/0005-audit-log-unveraenderlich.md`.
