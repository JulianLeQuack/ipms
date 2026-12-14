---
name: new-requirement
description: Spec-driven workflow for a new or changed requirement, scaled by change size (S, M, L) - spec first, failing test first, implement, make check, review for M/L, open PR. Use whenever the user describes a new feature, a change request or a change to existing behaviour.
argument-hint: "<Beschreibung der Anforderung> [als S|M|L]"
---

Anforderung: $ARGUMENTS

## 0. Größe bestimmen
Nach der Tabelle "Änderungsgröße" in CLAUDE.md. Lies dafür nur `specs/product.md` und die Spec des betroffenen Features. Nenne dem Nutzer die Größe in einem Satz mit Begründung und mach weiter; hat er eine Größe vorgegeben, gilt die.
Branch: `feat/REQ-<id>-<kurz>`. PR-Titel: `feat(REQ-…): …`.

## Größe S: der Thread macht alles selbst
1. In der betroffenen `spec.md` das Requirement ergänzen oder ein EARS-Kriterium hinzufügen (inkl. Fehlerfall). Unklar? Eine gezielte Frage an den Nutzer, sonst weiter. Status `approved`.
2. Test mit der REQ-ID schreiben, laufen lassen, er muss aus dem richtigen Grund fehlschlagen.
3. Kleinste Änderung, die ihn grün macht. Betroffene Tests, dann einmal `make check`.
4. Status `active`, Zeile in der Änderungshistorie. Selbstprüfung aus CLAUDE.md durchgehen.
5. PR nach Template, Größe S nennen.

## Größe M: der Thread macht alles selbst, ohne Subagents
1. `spec.md` des Features: Requirement mit EARS-Kriterien inkl. Fehlerfällen. Bei nicht-trivialem Aufbau ein kurzes `design.md` (Ansatz, Fehlertabelle, Sicherheit in einem Satz). Offene Fragen gesammelt an den Nutzer, sonst weiter; Status `approved`. Verlangen die Projektanweisungen eine Spec-Freigabe: kurze Zusammenfassung, auf "ok" warten.
2. Tests aus den Kriterien (niedrigste sinnvolle Ebene; Akzeptanztests nur für Kernabläufe, siehe CLAUDE.md), dann Code. Commits `test(REQ-…)`, `feat(REQ-…)`.
3. Betroffene Tests, dann einmal `make check`. Status `active`, Änderungshistorie. Selbstprüfung aus CLAUDE.md.
4. PR nach Template, Größe M nennen.

## Größe L: ein Opus-Durchgang für Spec und Design, ein Review
1. `spec-architect`, Modus KOMPAKT: Spec und Design in einem Durchgang. Gib ihm Feature-Ordner, Anforderung und alle bekannten Antworten mit.
2. Kommen `[KLÄREN]`-Fragen zurück: gesammelt mit Vorschlägen an den Nutzer, Antworten selbst einarbeiten (kein zweiter Opus-Aufruf), Status `approved`.
3. Tests und Code selbst schreiben (wie bei M). `make check`, Status `active`, Änderungshistorie.
4. `reviewer`, Modus REVIEW. Befunde selbst beheben, `make check` erneut; kein zweites Review, außer der Nutzer will es.
5. PR nach Template, Größe L nennen.

## Nach dem PR (alle Größen)
CI prüft Spec-Check, Change-Scope, `make check` und CVE-Scan (Secret-Scan und Container-Test laufen nur auf `main` und wöchentlich). Schlägt etwas fehl: Ursache beheben, keine Checks abschwächen, höchstens ein Versuch, dann den Nutzer fragen und den PR nicht weiter beobachten. Schwachstelle in einer Abhängigkeit: per Update beheben, sonst Risiko im PR beschreiben und fragen. Gefundenes Secret: sofort melden, der Nutzer muss es widerrufen.
