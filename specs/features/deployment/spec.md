# Feature: Betrieb im Container

## Ziel
Wer IPMS ausprobieren oder betreiben will, startet Anwendung und Datenbank mit einem einzigen Befehl, ohne Node.js oder PostgreSQL selbst einzurichten. Gelöst ist das, wenn auf einem frischen Rechner mit Docker nach `cp .env.example .env`, Eintragen des Startpassworts und einem Befehl die Anmeldeseite erreichbar ist.

## Nutzergeschichten
- Als Entwickler oder Tester möchte ich die gesamte Anwendung mit einem Befehl starten, damit ich sie lokal ausprobieren kann, auch auf macOS.
- Als Betreiber möchte ich, dass Zugangsdaten nur in meiner lokalen Konfiguration stehen und nie im Repository oder im Image, damit nichts Geheimes ausgeliefert wird.

## Requirements

### REQ-100: Anwendung mit einem Befehl starten
Status: active

Ein Befehl baut und startet Anwendung und Datenbank. Die Konfiguration (Admin-E-Mail, Startpasswort) kommt aus einer lokalen Datei, die nicht im Repository liegt.

Akzeptanzkriterien:
1. WENN ein Betreiber mit vorhandener lokaler Konfigurationsdatei den Startbefehl ausführt, DANN SOLL das System Anwendung und Datenbank starten und die Anmeldeseite unter http://localhost:3000/anmeldung bereitstellen.
2. WENN das System erstmals startet, DANN SOLL das System den Datenbestand anlegen und das Schema herstellen.
3. WENN das System gestoppt und erneut gestartet wird, DANN SOLL das System die gespeicherten Daten behalten.
4. FALLS die lokale Konfigurationsdatei fehlt, DANN SOLL der Startbefehl mit einer deutschen Meldung abbrechen, die auf die Vorlage `.env.example` verweist, und nichts starten.
5. FALLS Docker nicht installiert ist, DANN SOLL der Startbefehl mit einer deutschen Meldung abbrechen, die auf die Installation verweist.
6. FALLS noch kein Admin existiert und das Startpasswort fehlt, DANN SOLL das System den Start nach REQ-005 abbrechen, und der Fehler ist im Protokoll des Containers lesbar.
7. WENN der Stoppbefehl ausgeführt wird, DANN SOLL das System Anwendung und Datenbank beenden.

### REQ-101: Sicheres Image und sichere Voreinstellungen
Status: active

Das ausgelieferte Image enthält nur, was zum Betrieb nötig ist, und enthält keine Geheimnisse.

Akzeptanzkriterien:
1. Das System SOLL die Anwendung im Container ohne Administratorrechte ausführen.
2. Das System SOLL das Image ohne Zugangsdaten, ohne lokale Konfigurationsdatei und ohne Entwicklungsabhängigkeiten ausliefern.
3. Das System SOLL Anwendung und Datenbank im Compose-Betrieb nur an der lokalen Adresse 127.0.0.1 des Rechners erreichbar machen.
4. FALLS die Anwendung im Container nicht antwortet, DANN SOLL das System den Container als nicht gesund melden.
5. Das System SOLL das Image und das Build-Artefakt ohne hochgeladene Dokumente oder andere Nutzdaten, ohne Quellcode und ohne Tests ausliefern.
6. Das System SOLL jede Antwort mit Schutz-Headern ausliefern: keine Angabe des eingesetzten Frameworks, kein Erraten von Inhaltstypen durch den Browser, Referrer nur innerhalb der Anwendung, keine Browserfunktionen wie Kamera, Mikrofon oder Standort, Formularziele und Basisadresse nur die eigene Anwendung, keine eingebetteten Plugins.

## Nicht Teil dieses Features
- Kubernetes (siehe ADR 0004, vorgemerkt: Image, Migrationen als Job, Secrets)
- TLS und Reverse Proxy, Datenbank-Backups
- Produktivbetrieb mit Datenbankpasswort (der Compose-Betrieb ist für lokalen Einsatz)

## Offene Fragen
Keine.

## Prüfliste vor der Freigabe
- [x] Keine `[KLÄREN: …]` mehr offen
- [x] Jedes Kriterium ist ein einzelner, testbarer SOLL-Satz
- [x] Fehlerfälle und Grenzwerte sind abgedeckt
- [x] Keine Technik in dieser Datei (gehört in design.md)
- [x] Keine spekulativen Funktionen
- [x] Erfolg ist messbar

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-11 | Entwurf und Freigabe | REQ-100, REQ-101 | #10 |
| 2026-12-15 | Kein Projektverzeichnis und keine Dokumente im Image, Schutz-Header | REQ-101, BUG-4 | – |
