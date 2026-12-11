# BUG-3: `make db-up` legt die Datenbank `ipms` nicht an

Status: fixed
Betrifft: REQ-001
Gemeldet: 2026-12-11, lokaler Starttest auf macOS (durch Prüfen der Konfiguration gefunden)

## Reproduktion
1. Mit leerem Volume `make db-up` ausführen.
2. Die App mit `DATABASE_URL` aus `.env.example` (`…/ipms`) starten.
Umgebung: docker-compose.yml ohne `POSTGRES_DB`; das Image legt dann nur `postgres` an.

## Ist-Verhalten (Fehler)
WENN die Datenbank per `make db-up` neu angelegt wird, DANN fehlt die Datenbank `ipms`, die die App erwartet.

## Soll-Verhalten
WENN die Datenbank per `make db-up` neu angelegt wird, DANN SOLL die Datenbank aus `DATABASE_URL` der Vorlage vorhanden sein.

## Unverändertes Verhalten
WENN die Tests laufen, DANN SOLL die Datenbank `postgres` WEITERHIN für `IPMS_TEST_DATABASE_URL` vorhanden sein.

## Ursache
In `docker-compose.yml` fehlte `POSTGRES_DB`, und die App legt selbst nur Tabellen an, keine Datenbank.

## Spec-Lücke
Nein (Entwicklungsumgebung).
