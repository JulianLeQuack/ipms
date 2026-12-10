# BUG-1: Unbehandelter Fehler in Testinfrastruktur lässt `make test` in CI sporadisch scheitern

Status: fixed
Betrifft: REQ-001
Gemeldet: 2026-12-10, CI-Lauf auf main nach Merge von PR #8 (Schritt "make test")

## Reproduktion
1. `make test` in CI ausführen (Lauf 48646204672).
2. Alle Tests bestehen, Vitest meldet aber "Unhandled Errors": `terminating connection due to administrator command` (57P01) aus `tests/integration/auth/users.property.test.ts`; Exit-Code 1.
Umgebung: GitHub Actions, PostgreSQL-Service; lokal nicht reproduzierbar (Wettlauf).

## Ist-Verhalten (Fehler)
WENN die Testdatenbank im `afterAll` per `DROP DATABASE … WITH (FORCE)` gelöscht wird, während die Verbindung des Test-Pools nach `pool.end()` noch schließt, DANN emittiert der Pool ein `error`-Ereignis ohne Listener und Vitest bricht den Lauf mit einem unbehandelten Fehler ab.

## Soll-Verhalten
WENN eine ruhende Verbindung eines Test-Pools beim Aufräumen abgebrochen wird, DANN SOLL das keinen unbehandelten Fehler auslösen.

## Unverändertes Verhalten
WENN ein Test tatsächlich eine Abfrage mit Verbindungsfehler ausführt, DANN SOLL dieser Fehler WEITERHIN beim Aufrufer ankommen und den Test scheitern lassen.

## Ursache
`pg.Pool.end()` entfernt Clients sofort aus der Liste, der Idle-Listener des Pools bleibt aber bis zum Schließen des Sockets aktiv und ruft `pool.emit("error")`. Die Test-Pools in `tests/support/db.ts` haben (anders als der Anwendungs-Pool) keinen `error`-Listener; `emit("error")` ohne Listener wirft.

## Spec-Lücke
Nein (Testinfrastruktur, kein Produktverhalten).
