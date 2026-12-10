<!-- Titel nach Conventional Commits: feat(REQ-012): …, fix(BUG-3): …, chore: …, deps: … -->

**Größe:** S / M / L (Begründung in einem Satz)

## Anforderungen
- REQ-…: <Titel> (neu / geändert / deprecated)
- BUG-…: <falls Bugfix, mit Datei in specs/bugs/>

## Spec-Änderung
<Was hat sich in specs/ geändert, in 2 bis 4 Sätzen. Annahmen nennen.>

## Testnachweis (vor dem PR ausgeführt)
| Prüfung | Ergebnis | Nachweis |
|---------|----------|----------|
| `make spec-check` | | |
| `make lint` / `make format-check` | | |
| `make test` (inkl. Coverage) | | |
| `make acceptance` | | |
| `make build` | | |
| Fehlerfälle aus der Spec | | |
| Unverändertes Verhalten (bei Bugfix) | | |
| Nicht geprüft (und warum) | | |

## Review
<S: Selbstprüfung aus CLAUDE.md erledigt. M/L: Ergebnis des reviewer-Agents, Freigabe oder behobene Punkte>

## Verfassung
<Keine Abweichung, oder: Artikel, Begründung, Verweis auf design.md>

## Geänderte oder gelöschte Tests
<Keine, oder Begründung mit Verweis auf die Spec-Änderung>
