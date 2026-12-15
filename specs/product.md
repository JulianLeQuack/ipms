# Produkt: IPMS

## Vision
IPMS verwaltet Schutzrechte (Patente, Marken, Gebrauchsmuster, Designs) einer Kanzlei oder Patentabteilung an einem Ort: Akten, Beteiligte, Fristen, Jahresgebühren und Dokumente. Es soll die Kernfunktionen etablierter Systeme wie Inprotech oder Patorg abdecken, ohne dass Fristen übersehen werden oder Akten in Tabellen und Ordnern verstreut sind.

## Nutzer
Ein Team (Annahme: 2 bis 50 Personen) in einer Organisation. Rollen: Admin (Benutzer und Stammdaten), Bearbeiter (Akten, Fristen, Dokumente pflegen), Lesen (nur ansehen).

## Plattform und Stack
Web-Anwendung. TypeScript, Next.js, PostgreSQL in Docker, Dokumente im Dateisystem; Tests mit Vitest, fast-check und Playwright. Begründung und Nachteile in `decisions/0001-stack.md`.

## Erfolgskriterien
- Jede Frist und Jahresgebühr einer Akte ist erfasst, und die Fälligkeitsliste zeigt alle offenen Fristen der nächsten 90 Tage nach Datum sortiert.
- Eine Akte samt Familie, Beteiligten, Fristen und Dokumenten ist in höchstens drei Klicks von der Suche aus erreichbar.
- Jede Änderung an Akten, Fristen und Beteiligten ist im Audit-Log nachvollziehbar.

## Erste Version (Bauplan)
1. Benutzer, Login und Rollen: `specs/features/auth/spec.md`
2. Audit-Log: `specs/features/audit/spec.md`
3. Beteiligte (Anmelder, Erfinder, Vertreter, Mandanten): `specs/features/parties/spec.md`
4. Schutzrechtsakten mit Familien: `specs/features/cases/spec.md`
5. Fristen und Jahresgebühren mit Fälligkeitsliste: `specs/features/deadlines/spec.md`
6. Dokumente pro Akte: `specs/features/documents/spec.md`
7. Frontend/UX (PR 19)
8. Lokale KI (letzter Schritt, setzt 3 bis 6 und das Audit-Log voraus): `specs/features/ai/spec.md`

Features 3 und 4 hängen aufeinander auf (Akten verweisen auf Beteiligte), 5 und 6 auf Akten. Parallel nur: 5 und 6 nach Abschluss von 4.

## Bewusst nicht enthalten
Amtsschnittstellen (EPO, DPMA), Rechnungsstellung, automatische Gebührenberechnung je Land, Mehrmandantenfähigkeit, E-Mail-Versand von Erinnerungen, Cloud-KI (die KI läuft ausschließlich lokal), Import aus Fremdsystemen, Mehrsprachigkeit der Oberfläche (nur Deutsch).

## Qualitätsanforderungen
Vertraulichkeit (Login, Rollen, Audit-Log), deutsche Oberfläche, Datenhaltung ohne externe Dienste. Messbar in `specs/features/quality/spec.md`.

## Annahmen und offene Fragen
- Annahme: eine Organisation pro Installation; Daten wachsen auf höchstens einige zehntausend Akten.
- Annahme: Repo öffentlich, enthält keine Echtdaten.
- Annahme: Jahresgebühren werden manuell erfasst, nicht berechnet.
- Offen: Siehe `[KLÄREN]` in den Feature-Specs.
