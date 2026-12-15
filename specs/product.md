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
7. Frontend/UX (letzter Schritt, nach allen Fachfeatures): Bedienbarkeit, einheitliches Design, Performance. Anforderungen siehe unten; die Feature-Spec `specs/features/frontend/spec.md` wird erst zu Beginn dieses Schritts angelegt.
8. Lokale KI (ganz am Ende, nach Frontend/UX; setzt 3 bis 6 und das Audit-Log voraus): `specs/features/ai/spec.md`

Features 3 und 4 hängen aufeinander auf (Akten verweisen auf Beteiligte), 5 und 6 auf Akten. Parallel nur: 5 und 6 nach Abschluss von 4.

### Schritt 7: Frontend/UX (Zielanforderungen)
Gilt für alle bestehenden Oberflächen; jede Zeile wird beim Anlegen der Feature-Spec zu einem EARS-Kriterium mit Test.
- Datumsfelder: Die Oberfläche bietet einen Datepicker mit Tastatureingabe im Format TT.MM.JJJJ; ungültige Daten (z. B. 31.02.) werden mit Feldfehler abgelehnt.
- Validierung: Bei fehlgeschlagener Validierung bleiben alle Eingaben erhalten, jeder Fehler steht direkt am betroffenen Feld (verknüpft per `aria-describedby`), der Fokus springt auf das erste fehlerhafte Feld.
- Konsistentes Design: Gemeinsame Komponenten und Design-Tokens (Farben, Abstände, Schrift) für Formulare, Tabellen, Dialoge und Meldungen; keine eigenen Einzelstile pro Seite.
- Listen: Akten-, Fristen- und Beteiligtenlisten sind serverseitig paginiert (Standard 50 Einträge) und sortier- sowie filterbar; Antwort bei 50 000 Akten unter 500 ms (Server, p95).
- Ladezeit: Largest Contentful Paint unter 2,5 s und Interaktion (INP) unter 200 ms für Startseite, Akten- und Fälligkeitsliste auf Referenzhardware; JavaScript-Bundle pro Seite höchstens 200 KB (gzip); Messung per Playwright in CI.
- Rückmeldung: Jede Aktion zeigt innerhalb von 100 ms Ladezustand oder Ergebnis; kein Datenverlust beim Seitenwechsel mit ungespeicherten Änderungen (Warnung).
- Barrierefreiheit (Basis, WCAG 2.2 AA): vollständig per Tastatur bedienbar, sichtbarer Fokus, Beschriftung aller Felder, Kontrast mindestens 4,5:1; automatische Prüfung mit axe ohne Verstöße auf den Kernseiten.

**Stack-Entscheidung:** Das Frontend bleibt React mit Next.js (Server Components, Streaming). Ein Wechsel auf Vue oder eine getrennte SPA brächte keinen Performance-Gewinn, aber Mehraufwand. Hinzu kommen nur bei Bedarf kleine Bibliotheken (z. B. Komponentenbasis, Datepicker), jeweils mit Begründung im PR.

## Bewusst nicht enthalten
Amtsschnittstellen (EPO, DPMA), Rechnungsstellung, automatische Gebührenberechnung je Land, Mehrmandantenfähigkeit, E-Mail-Versand von Erinnerungen, Cloud-KI (die KI läuft ausschließlich lokal), Import aus Fremdsystemen, Mehrsprachigkeit der Oberfläche (nur Deutsch).

## Qualitätsanforderungen
Vertraulichkeit (Login, Rollen, Audit-Log), deutsche Oberfläche, Datenhaltung ohne externe Dienste. Messbar in `specs/features/quality/spec.md`.

## Annahmen und offene Fragen
- Annahme: eine Organisation pro Installation; Daten wachsen auf höchstens einige zehntausend Akten.
- Annahme: Repo öffentlich, enthält keine Echtdaten.
- Annahme: Jahresgebühren werden manuell erfasst, nicht berechnet.
- Offen: Siehe `[KLÄREN]` in den Feature-Specs.
