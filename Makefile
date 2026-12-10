# Befehlsvertrag des Projekts: Claude, CI und Menschen rufen nur diese Targets auf.
# Beim Einrichten trägt Claude für jedes Target die Befehle des konkreten Stacks ein.
.RECIPEPREFIX = >
.PHONY: setup lint format-check test acceptance build spec-check check

setup:          ## Abhängigkeiten installieren (reproduzierbar, aus dem Lockfile)
> npm ci

lint:           ## statische Analyse inkl. Typprüfung, Warnungen sind Fehler
> npx tsc --noEmit && npx eslint . --max-warnings 0

format-check:   ## Formatierung prüfen, ohne zu ändern
> npx prettier --check .

test:           ## Unit-, Eigenschafts- und Integrationstests, mit Coverage-Grenze
> npx vitest run --coverage

acceptance:     ## Akzeptanztests: Nutzerszenarien aus den Specs automatisiert (UI, API oder CLI)
> npx playwright test

build:          ## auslieferbares Artefakt bauen
> npm run build

spec-check:     ## Specs gültig, jedes aktive Requirement und jeder behobene Bug hat einen Test
> @python3 scripts/check_specs.py

check: spec-check lint format-check test acceptance build  ## alles, was vor einem PR grün sein muss
