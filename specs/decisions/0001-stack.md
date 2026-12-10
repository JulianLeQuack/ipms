# 0001: Stack TypeScript, Next.js, PostgreSQL

- Status: akzeptiert
- Datum: 2026-12-10
- Betrifft: alle

## Kontext
Web-Anwendung für ein Team mit Login, relationalen Daten (Akten, Beteiligte, Fristen) und Dokumenten. Setup soll mit GitHub Free und in Cloud-Threads laufen.

## Entscheidung
TypeScript (strict) mit Next.js (App Router) für Oberfläche und Server in einer Codebasis. PostgreSQL in Docker als Datenbank. Dokumente im Dateisystem. Tests mit Vitest, fast-check und Playwright. Die Wahl der Datenbank-Bibliothek und des Login-Verfahrens fällt im ersten Feature (`auth`) per eigenem ADR.

## Konsequenzen
- Eine Sprache und eine Codebasis für Frontend und Backend, geringe Einstiegshürde.
- Relationale Daten und Transaktionen passen zu Akten und Fristen.
- Nachteil: Next.js ändert sich schnell; Upgrades brauchen Pflege.
- Nachteil: Datenbank und Dateispeicher müssen betrieben und gesichert werden.
