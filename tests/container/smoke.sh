#!/bin/sh
# REQ-100, REQ-101: Container-Test gegen echte Container. Aufruf: make docker-smoke
# Nutzt ein eigenes Compose-Projekt und eigene Ports, berührt .env und das Entwicklungs-Volume nicht.
set -eu
cd "$(dirname "$0")/../.."

PROJECT=ipms-smoke
export IPMS_ADMIN_EMAIL=smoke@example.test
# Wegwerf-Passwort pro Lauf, kein Wert im Repository.
IPMS_ADMIN_PASSWORD="smoke-$(date +%s)-$$-passwort"
export IPMS_ADMIN_PASSWORD
compose() { docker compose -p "$PROJECT" -f docker-compose.yml -f tests/container/compose.smoke.yml "$@"; }
fail() { echo "FEHLER: $1"; compose logs --no-color 2>&1 | tail -40; exit 1; }
cleanup() { compose down -v >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

echo "REQ-100.1: starten und Anmeldeseite abrufen"
compose up -d --build --wait || fail "Start mit --wait fehlgeschlagen"
curl -fsS http://127.0.0.1:3300/anmeldung | grep -qi "anmeld" || fail "Anmeldeseite fehlt"

echo "REQ-100.2: Datenbank ipms und Schema"
compose exec -T db psql -U postgres -d ipms -tAc "select count(*) from schema_migrations" | grep -qE '^[1-9]' \
  || fail "Datenbank ipms oder Migrationen fehlen"

echo "REQ-101.1: kein Root"
[ "$(compose exec -T app id -u)" != "0" ] || fail "App läuft als root"

echo "REQ-101.2, REQ-101.5, BUG-4: keine .env, kein Quellcode, keine Daten, keine Entwicklungsabhängigkeiten im Image"
compose exec -T app sh -c '! ls -A /app | grep -q "^\.env" && test ! -e /app/src && test ! -e /app/tests && test ! -e /app/data && test ! -e /app/node_modules/typescript && test ! -e /app/node_modules/vitest && test ! -e /app/node_modules/@playwright' \
  || fail ".env oder Entwicklungsabhängigkeiten im Image"

echo "REQ-101.3: Ports nur an 127.0.0.1"
compose port app 3000 | grep -q '^127.0.0.1:' || fail "App-Port nicht an 127.0.0.1 gebunden"
compose port db 5432 | grep -q '^127.0.0.1:' || fail "DB-Port nicht an 127.0.0.1 gebunden"

echo "REQ-100.3: Daten bleiben nach Stopp und Neustart"
compose exec -T db psql -U postgres -d ipms -c "create table smoke_marker(x int)" >/dev/null
compose down
compose up -d --wait || fail "Neustart fehlgeschlagen"
compose exec -T db psql -U postgres -d ipms -tAc "select to_regclass('smoke_marker')" | grep -q smoke_marker \
  || fail "Daten nach Neustart verloren"

echo "REQ-100.7: Stopp beendet alles"
compose down
[ -z "$(compose ps -q)" ] || fail "Container laufen noch"

echo "REQ-100.6: ohne Startpasswort bricht der Start mit lesbarer Meldung ab"
compose down -v >/dev/null
IPMS_ADMIN_PASSWORD= compose up -d --wait >/dev/null 2>&1 && fail "Start ohne Passwort hätte scheitern müssen"
compose logs app 2>&1 | grep -q "IPMS_ADMIN_PASSWORD" || fail "Meldung zum fehlenden Passwort fehlt im Protokoll"

echo "REQ-101.4: nicht antwortende App wird als unhealthy gemeldet"
IMAGE=$(compose images -q app | head -1)
BAD=$(docker run -d --entrypoint sleep --health-start-period 1s --health-interval 1s --health-timeout 2s --health-retries 2 "$IMAGE" 300)
trap 'docker rm -f "$BAD" >/dev/null 2>&1 || true; cleanup' EXIT
i=0
until [ "$(docker inspect -f '{{.State.Health.Status}}' "$BAD")" = unhealthy ]; do
  i=$((i + 1)); [ "$i" -le 30 ] || fail "Container wurde nicht als unhealthy gemeldet"; sleep 1
done

echo "OK: Container-Test bestanden"
