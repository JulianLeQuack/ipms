# 0004: Container-Betrieb mit Docker Compose

- Status: akzeptiert
- Datum: 2026-12-11
- Betrifft: REQ-100, REQ-101
- Ergänzt ADR 0002: Die Compose-Datei dient nicht mehr nur Entwicklung und Tests, sondern auch dem lokalen Betrieb.

## Kontext
Die App soll lokal mit einem Befehl laufen, auch auf macOS ohne eigene Node- und PostgreSQL-Einrichtung. `next.config.ts` nutzt bereits `output: "standalone"` (ADR 0002). Docker ist die verbreitete Lösung; Kubernetes ist später geplant.

## Entscheidung
- Mehrstufiges `Dockerfile` (`node:22-alpine`), Laufzeit-Stufe nur mit Standalone-Artefakt, Benutzer `node`, `HOSTNAME=0.0.0.0`, Healthcheck. Vorgehen nach dem [Docker-Leitfaden für Next.js](https://docs.docker.com/guides/nextjs/containerize/).
- `docker-compose.yml` mit `db` und `app`; Konfiguration und Geheimnisse nur aus der lokalen `.env`. Targets: `make up` (alles starten), `make down` (stoppen), `make docker-smoke` (Container-Test, eigener CI-Job). Ein Befehl: `make up` (Makefile ohne GNU-Make-4-Funktionen, läuft mit macOS-Make 3.81, siehe BUG-2).
- Keine neue npm-Abhängigkeit. Docker Desktop (oder ein Docker-kompatibler Ersatz) wird als Voraussetzung dokumentiert ([Docker Desktop für Mac](https://docs.docker.com/desktop/setup/install/mac-install/)).
- Der Compose-Betrieb bleibt lokal (127.0.0.1, DB ohne Passwort). Basis-Image per Tag, nicht per Digest; Dependabot-Eintrag für Docker folgt bei Bedarf.

## Später: Kubernetes (vorgemerkt, nicht gebaut)
Vor einer eigenen Spec zu klären:
- **Image:** dasselbe Image aus einer Registry, Tag je Version/Commit, Digest-Pinning, Image-Scan in CI.
- **Migrationen als Job:** Heute migriert die App beim Start unter Advisory Lock (ADR 0002). Bei mehreren Replikas ist ein eigener Migrations-Job (Helm-Hook bzw. `initContainer`) sauberer; dann braucht die App einen Schalter "Migrationen überspringen" und ein Migrations-Kommando im Image.
- **Secrets:** `IPMS_ADMIN_*` und Datenbank-URL als Kubernetes-Secrets (oder externer Secret-Store), Datenbank mit Passwort/TLS, kein `trust`.
- Außerdem: Readiness-/Liveness-Probes (Endpunkt `/anmeldung` ist nur Notlösung, besser eigener Health-Endpunkt), Ingress mit TLS und Host-Header-Regeln, Dokumentenspeicher als persistentes Volume.

## Konsequenzen
- Eine Image-Quelle für lokal und später Cluster.
- Der Smoke-Test braucht Docker und läuft deshalb als eigener CI-Job, nicht in `make check`.
- Passwortloses `trust` der Datenbank ist nur wegen der Bindung an 127.0.0.1 vertretbar.
