# Specs

## Aufbau
```
specs/
├── constitution.md        Grundsätze, gegen die alles geprüft wird
├── product.md             Produktbild, erste Version, Qualitätsziele
├── features/<feature>/
│   ├── spec.md            WAS und WARUM: Requirements mit Akzeptanzkriterien (keine Technik)
│   ├── design.md          WIE: kurz, nur wenn nötig (bei S nie, bei M nur bei nicht-trivialem Aufbau, bei L immer)
│   └── tasks.md           Reihenfolge der Umsetzung (nur auf Wunsch bei großen Features; sonst ein Abschnitt in design.md)
├── bugs/BUG-<n>-<kurz>.md Fehlerbeschreibung: Ist, Soll, Unverändert
├── decisions/NNNN-*.md    Architekturentscheidungen (ADR, nur selten, siehe CLAUDE.md)
└── _templates/            Vorlagen für alle Dateien oben
```

Pro Feature ein Ordner. Ist ein Feature zu groß für eine Review-Runde, wird es geteilt. Kleine Änderungen (Größe S, siehe CLAUDE.md) ändern nur `spec.md` oder legen eine Bug-Datei an.

## Requirements
- Überschrift `### REQ-001: Kurzer Titel` in einer `spec.md`. IDs sind projektweit eindeutig, laufen hoch und werden **nie** wiederverwendet.
- Direkt darunter `Status:` mit einem dieser Werte:

| Status | Bedeutung | Bedingung |
|---|---|---|
| `draft` | in Arbeit | darf `[KLÄREN: …]` enthalten |
| `approved` | freigegeben, Umsetzung darf beginnen | keine `[KLÄREN: …]`, mindestens ein Akzeptanzkriterium |
| `active` | umgesetzt und getestet | wie `approved`, plus mindestens ein Test mit der ID |
| `deprecated` | entfällt | wird nicht gelöscht, Tests werden entfernt |

- Optional `Verifikation: manual`, wenn ein Kriterium nicht automatisierbar ist. Im PR begründen.

## Akzeptanzkriterien im EARS-Format
Jedes Kriterium ist ein Satz mit **SOLL**, einzeln testbar:

| Muster | Form |
|---|---|
| immer | Das System SOLL <Reaktion>. |
| Ereignis | WENN <Auslöser>, DANN SOLL das System <Reaktion>. |
| Zustand | SOLANGE <Zustand>, SOLL das System <Reaktion>. |
| Fehlerfall | FALLS <unerwünschte Situation>, DANN SOLL das System <Reaktion>. |
| Option | WO <Funktion vorhanden ist>, SOLL das System <Reaktion>. |

Jedes Requirement mit Eingaben, Zuständen oder externen Abhängigkeiten braucht mindestens ein `FALLS`-Kriterium (Verfassung, Artikel 5).

## Tests
Jeder Test nennt im Namen die ID, die er prüft: `REQ-012: …` oder `BUG-3: …`. Regeln, die für alle Eingaben gelten ("für jede gültige Liste bleibt die Reihenfolge erhalten"), werden als eigenschaftsbasierte Tests geschrieben, wo der Stack das unterstützt.

## Automatische Prüfung
`make spec-check` (läuft auch in CI) prüft: eindeutige IDs, gültiger Status, keine offenen `[KLÄREN` in `approved`/`active`, mindestens ein Kriterium, Test für jedes `active`-Requirement, Test für jeden behobenen Bug. Fehlende Fehlerfall-Kriterien sind eine Warnung.
