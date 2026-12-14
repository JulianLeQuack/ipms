# Verfassung des Projekts

Nicht verhandelbare Grundsätze. Jede Spec, jedes Design und jeder PR wird gegen diese Artikel geprüft. Eine Abweichung braucht eine Begründung im Abschnitt "Abweichungen" des Designs. Die Verfassung selbst ändert sich nur per ADR in `specs/decisions/`, mit Begründung und Folgenabschätzung.

## Artikel 1: Die Spec ist die Quelle der Wahrheit
Verhalten, das nicht in einer Spec steht, wird nicht gebaut. Ändert sich Verhalten, ändert sich zuerst die Spec, im selben PR wie der Code.

## Artikel 2: Was und Warum getrennt vom Wie
`spec.md` beschreibt, was Nutzer brauchen und warum, ohne Technik. `design.md` beschreibt, wie. Technische Details in einer Spec sind ein Fehler.

## Artikel 3: Nicht raten
Unklares wird mit `[KLÄREN: konkrete Frage]` markiert und vor der Freigabe geklärt. Keine Annahme ohne Kennzeichnung `Annahme:`.

## Artikel 4: Test zuerst
Bei Bugfixes und Logik gibt es den Test vor der Implementierung und er schlägt aus dem richtigen Grund fehl. Bei reiner Oberfläche und Texten dürfen Test und Code zusammen entstehen. Tests laufen auf der niedrigsten sinnvollen Ebene; Akzeptanztests nur für Kernabläufe (siehe CLAUDE.md, ADR 0006).

## Artikel 5: Fehlerfälle sind Anforderungen
Jedes Requirement mit Eingaben, Zuständen oder externen Abhängigkeiten hat mindestens ein Kriterium für den Fehlerfall (`FALLS …, DANN SOLL …`): ungültige Eingaben, Grenzwerte, fehlende Verbindung, leere Daten, Nebenläufigkeit.

## Artikel 6: Echt vor Attrappe
Tests laufen gegen echte Abhängigkeiten, wo das in der Umgebung möglich ist (echte Datenbank, echtes Dateisystem). Mocks nur für Dienste, die nicht verfügbar oder nicht deterministisch sind, und dann mit Vertragstest.

## Artikel 7: Einfachheit
Die einfachste Lösung, die die Spec erfüllt. Keine spekulativen Features, keine Abstraktion "für später", Framework-Funktionen direkt nutzen statt sie zu umhüllen. Jede neue Laufzeit-Abhängigkeit wird im PR begründet; mit Architekturwirkung braucht sie ein ADR.

## Artikel 8: Sicher als Standard
Eingaben von außen werden validiert. Secrets liegen nie im Repo. Für Features mit Eingaben, Daten oder Netzwerk steht in `design.md` bzw. im Spec-Abschnitt eine kurze Bedrohungsbetrachtung (ein paar Sätze). Gemeldete Schwachstellen in Abhängigkeiten werden vor neuen Features behoben.

## Artikel 9: Beobachtbar und ehrlich scheitern
Fehler werden behandelt oder mit Kontext weitergegeben, nie stillschweigend verschluckt. Nutzer bekommen verständliche Fehlermeldungen, Entwickler genug Information zur Diagnose.

## Artikel 10: Prüfungen werden nicht abgeschwächt
Tests, Make-Targets, CI-Checks, Scan-Schwellen und Coverage-Grenzen werden nicht gelockert, um etwas grün zu bekommen. Nur per ADR.

## Projektspezifische Artikel
## Artikel 11: Vertraulichkeit
Schutzrechtsdaten sind vertraulich, auch vor der Anmeldung. Jeder Zugriff auf Daten und Dokumente setzt Anmeldung und passende Rolle voraus; die Prüfung geschieht auf dem Server, nie nur in der Oberfläche. Passwörter werden nur als Hash mit Salt gespeichert.

## Artikel 12: Nachvollziehbarkeit
Jede Änderung an Akten, Fristen, Beteiligten und Dokumenten wird mit Benutzer, Zeitpunkt, altem und neuem Wert protokolliert. Das Protokoll ist nur lesbar, nicht änderbar.

## Artikel 13: Fristen sind Daten, keine Vermutung
Fristen und Gebührendaten werden als Datum ohne Uhrzeit gespeichert. Das System rechnet nie stillschweigend; abgeleitete Fristen zeigen ihre Herleitung. Fehlerhafte Fristen sind der kostspieligste Fehler dieses Produkts und haben Vorrang vor Komfort.

## Artikel 14: Deutsche Oberfläche
Alle Texte der Oberfläche sind Deutsch, Datumsangaben im Format TT.MM.JJJJ.
