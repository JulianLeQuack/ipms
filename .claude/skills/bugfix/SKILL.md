---
name: bugfix
description: Workflow for bugs from user acceptance tests or production, scaled by change size - bug file with current, expected and unchanged behaviour, failing regression test first, fix, make check, review if not small, open PR, close spec gaps. Use whenever the user reports a bug, error, screenshot of wrong behaviour or failing scenario.
argument-hint: "<Bugbeschreibung, ggf. Screenshot> [als S|M|L]"
---

Bug: $ARGUMENTS

Die meisten Bugs sind **Größe S**: Der Thread arbeitet allein, ohne Subagents. Größe M oder L nur, wenn die Ursache unklar ist, mehrere Komponenten betrifft oder eine L-Bedingung aus CLAUDE.md trifft.

1. **Beschreiben**: nächste freie Nummer aus `specs/bugs/`, Datei `specs/bugs/BUG-<n>-<kurz>.md` nach `specs/_templates/bug.md`: Reproduktion, Ist, Soll, Unverändertes Verhalten, betroffene REQ-IDs. Fehlt etwas für die Reproduktion: gezielt nachfragen. Branch `fix/BUG-<n>-<kurz>`.
2. **Reproduzieren**: fehlschlagender Test `BUG-<n>: …` für das Soll-Verhalten, Tests `BUG-<n>: …` für das unveränderte Verhalten (die müssen schon grün sein). Nicht reproduzierbar → beschreiben, was versucht wurde, und den Nutzer fragen.
3. **Ursache** bestimmen (Root Cause, nicht Symptom) und in die Bug-Datei schreiben. Findest du sie nach zwei ernsthaften Anläufen nicht: Größe auf M, `implementer` mit Modell-Override `opus` für die Analyse.
4. **Spec-Lücke?** Legt die Spec das richtige Verhalten nicht fest: Kriterium in der `spec.md` ergänzen (bei S selbst, bei M/L über `spec-architect`), in der Bug-Datei vermerken.
5. **Fix**: kleinste Änderung. Betroffene Tests, dann einmal `make check`. Bug-Datei auf `Status: fixed`.
6. **Prüfen**: S → Selbstprüfung aus CLAUDE.md. M/L → `reviewer`, Modus REVIEW.
7. **PR** nach Template, Titel `fix(BUG-<n>): …`, mit Ursache, Größe und Testnachweis.

Nach dem PR gilt dasselbe wie bei `/new-requirement`: CI-Fehler höchstens zweimal selbst beheben, dann fragen und den PR nicht weiter beobachten.
