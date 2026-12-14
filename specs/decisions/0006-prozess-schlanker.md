# 0006: Prozess-Anforderungen senken (Tokenverbrauch)

- Status: akzeptiert
- Datum: 2026-12-14
- Betrifft: Verfassung Art. 4, 7, 8; CLAUDE.md (Größen, Rollen, Testumfang); CI; Coverage-Grenze

## Kontext
Der Aufwand pro Änderung ist für ein Pro-Abo zu hoch: Opus-Durchläufe für Spec, Analyse und Review auch bei M, Test-Pflicht auf allen Ebenen (Audit-Log als L: 479 Tests, 72 Akzeptanztests), ADRs für jede Abhängigkeit, CI-Schleifen mit Secret-Scan und Container-Test in jedem PR. Artikel 10 und 7 verlangen für Lockerungen ein ADR; dies ist es.

## Entscheidung
- Größen: Standard ist die kleinste passende Stufe. M läuft ohne Subagents; Opus nur noch bei L (ein `spec-architect`-Durchgang, ein `reviewer`-Review). `test-engineer`/`implementer` nur auf Wunsch.
- Tests: Test zuerst nur bei Bugfixes und Logik; Akzeptanztests nur für Kernabläufe (Richtwert 3 bis 5 pro Feature); Eigenschaftstests nur für Rechen- und Fristenlogik. Coverage-Grenze 80 % auf 70 %.
- ADRs nur für Stack, Architektur-Abhängigkeiten und bindende Regeln; Bedrohungsbetrachtung kurz.
- CI: Gitleaks und Container-Test nicht mehr in jedem PR, sondern auf `main` (und Gitleaks wöchentlich). Unverändert in jedem PR: Spec-Check, Change-Scope, `make check`, OSV-Scan.
- CI-Korrekturen auf eigenem PR: ein Versuch statt zwei.
- Unverändert: Verfassung Art. 1, 2, 3, 5, 6, 8 (Kern), 9 bis 14, Spec-first, `make check` vor jedem PR, Merge nur durch den Menschen.

## Konsequenzen
- Weniger Tokens und kürzere Laufzeit pro PR; Review durch zweite Instanz entfällt bei S und M, ein Fehler fällt dort später auf.
- Ein Secret im PR wird erst nach dem Merge gefunden; GitHub Push Protection oder ein Widerruf bleibt nötig.
- Vorhandene Tests bleiben; die Regeln gelten für neue Arbeit.
