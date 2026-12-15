# BUG-4: Build-Artefakt und Image enthalten das ganze Projektverzeichnis samt lokaler Dokumente

Status: fixed
Betrifft: REQ-101
Gemeldet: 2026-12-15, Gesamtprüfung (Code-Review und Test-Build)

## Reproduktion
1. Lokal ohne `IPMS_DOCUMENTS_DIR` arbeiten und ein Dokument hochladen (landet in `data/documents/`).
2. `make build` ausführen.
3. `ls .next/standalone` zeigt `data/documents/<Schlüssel>`, dazu `src/`, `tests/`, `specs/`, `.env`.
4. `make up` kopiert mit `COPY . .` dasselbe Verzeichnis in den Build-Kontext (`data/` steht nicht in `.dockerignore`) und das Standalone-Artefakt ins Laufzeit-Image.
Umgebung: Next.js 16.5 mit Turbopack, `output: "standalone"`.

## Ist-Verhalten (Fehler)
WENN die Anwendung gebaut wird, DANN übernimmt das Artefakt das ganze Projektverzeichnis, einschließlich lokal hochgeladener vertraulicher Dokumente, Quellcode, Tests und lokaler `.env`; im Docker-Image landen die Dokumente aus `data/`.

## Soll-Verhalten
WENN die Anwendung gebaut wird, DANN SOLL das Artefakt nur die zum Betrieb nötigen Dateien enthalten, keine hochgeladenen Dokumente, keinen Quellcode und keine Tests; der Docker-Build-Kontext SOLL `data/` ausschließen.

## Unverändertes Verhalten
WENN die Anwendung startet, DANN SOLL sie WEITERHIN die Migrationen aus `db/migrations` finden und Dokumente unter `IPMS_DOCUMENTS_DIR` (Standard `data/documents`) speichern und lesen.

## Ursache
`src/lib/documents/storage.ts` baut den Pfad mit `path.resolve(process.env.IPMS_DOCUMENTS_DIR || "data/documents")` und übergibt ihn an `fs`-Funktionen. Turbopack kann den Laufzeitwert nicht auflösen und nimmt für die Dateiverfolgung (Output File Tracing) deshalb das ganze Projekt ins Artefakt; der Build meldet das als Warnung „causes the whole project to be traced“. Zusätzlich fehlte `data/` in `.dockerignore`.

## Spec-Lücke
Ja: REQ-101 nannte nur Zugangsdaten, lokale Konfiguration und Entwicklungsabhängigkeiten. Kriterium 5 (keine Nutzdaten, kein Quellcode im Image) ergänzt; im selben PR Kriterium 6 (Schutz-Header jeder Antwort).
