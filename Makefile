# Befehlsvertrag des Projekts: Claude, CI und Menschen rufen nur diese Targets auf.
# Beim Einrichten trägt Claude für jedes Target die Befehle des konkreten Stacks ein.
.PHONY: setup db-up up down docker-smoke lint format-check test acceptance build spec-check check

# Datenbank für Tests (ADR 0002): lokal per `make db-up`, in CI als Service-Container.
IPMS_TEST_DATABASE_URL ?= postgres://postgres@127.0.0.1:5432/postgres
export IPMS_TEST_DATABASE_URL

setup:          ## Abhängigkeiten installieren (reproduzierbar, aus dem Lockfile)
	npm ci

db-up:          ## lokale PostgreSQL-Datenbank für Entwicklung und Tests starten (Docker)
	docker compose up -d --wait db

up:             ## Anwendung und Datenbank im Container bauen und starten (Docker, braucht .env)
	@command -v docker >/dev/null 2>&1 || { echo "Fehler: Docker ist nicht installiert. Siehe README, Abschnitt 'Mit Docker starten'."; exit 1; }
	@test -f .env || { echo "Fehler: .env fehlt. Zuerst 'cp .env.example .env' ausführen und IPMS_ADMIN_PASSWORD eintragen (mindestens 12 Zeichen)."; exit 1; }
	docker compose up -d --build --wait

down:           ## Anwendung und Datenbank stoppen (Daten bleiben im Volume erhalten)
	docker compose down

docker-smoke:   ## Container-Test gegen echte Container (Docker nötig, läuft in CI als eigener Job)
	@sh tests/container/smoke.sh

lint:           ## statische Analyse inkl. Typprüfung, Warnungen sind Fehler
	npx tsc --noEmit && npx eslint . --max-warnings 0

format-check:   ## Formatierung prüfen, ohne zu ändern
	npx prettier --check .

test:           ## Unit-, Eigenschafts- und Integrationstests, mit Coverage-Grenze
	npx vitest run --coverage

acceptance:     ## Akzeptanztests: Nutzerszenarien aus den Specs automatisiert (UI, API oder CLI)
	npx playwright test

build:          ## auslieferbares Artefakt bauen
	npm run build

spec-check:     ## Specs gültig, jedes aktive Requirement und jeder behobene Bug hat einen Test
	@python3 scripts/check_specs.py

check: spec-check lint format-check test acceptance build  ## alles, was vor einem PR grün sein muss
