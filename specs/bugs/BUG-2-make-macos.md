# BUG-2: `make` bricht auf macOS mit "missing separator" ab

Status: fixed
Betrifft: REQ-001
Gemeldet: 2026-12-11, lokaler Starttest auf macOS

## Reproduktion
1. Auf macOS im Repo `make setup` ausführen.
2. Ausgabe: `Makefile:11: *** missing separator.  Stop.`
Umgebung: macOS 27.2.1 (arm64), mitgeliefertes GNU Make 3.81.

## Ist-Verhalten (Fehler)
WENN ein `make`-Target mit GNU Make 3.81 aufgerufen wird, DANN bricht Make beim Einlesen des Makefiles ab.

## Soll-Verhalten
WENN ein `make`-Target mit GNU Make 3.81 oder neuer aufgerufen wird, DANN SOLL das System die Befehle des Targets ausführen.

## Unverändertes Verhalten
WENN ein Target unter Linux (CI) aufgerufen wird, DANN SOLL das System WEITERHIN dieselben Befehle ausführen.

## Ursache
Das Makefile setzte `.RECIPEPREFIX = >`. Die Variable gibt es erst ab GNU Make 3.82; 3.81 erwartet Tabs vor Rezeptzeilen.

## Spec-Lücke
Nein (Entwicklungswerkzeug, kein Produktverhalten).
