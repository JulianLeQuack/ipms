# IPMS

IP-Management-System zur Verwaltung von Schutzrechten (Patente, Marken, Gebrauchsmuster, Designs).

## Voraussetzungen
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
