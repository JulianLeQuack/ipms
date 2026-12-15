# Feature: Lokale KI

## Ziel
Eine lokal betriebene KI unterstützt das Team bei formalen Prüfungen, der Suche in Akten und Dokumenten und beim Entwurf von Amtsschreiben. Gelöst, wenn ein Bearbeiter einen Entwurf oder ein Prüfergebnis erhält, jede Aussage auf eine Quelle zurückführen kann und nichts ohne seine Bestätigung wirksam wird. Letzter Schritt des Bauplans; setzt Akten, Fristen, Dokumente, Audit-Log und Rollen voraus.

## Nutzergeschichten
- Als Bearbeiter möchte ich ein Patent formal gegen die aktuellen Gesetze prüfen lassen, um Mängel vor der Einreichung zu finden.
- Als Benutzer möchte ich Informationen in Akten und Dokumenten per Frage finden, mit Quellenangabe.
- Als Bearbeiter möchte ich Entwürfe für E-Mails an Ämter erhalten, die ich prüfe und selbst freigebe.
- Als Bearbeiter möchte ich aus E-Mails von Mandanten Aktenvorschläge erhalten (Text wird zunächst manuell eingefügt), Amtsbescheide auswerten lassen und Dokumente automatisch einordnen lassen.
- Als Benutzer möchte ich einer Akte im Chat Fragen stellen und eine Zusammenfassung zu Inhalt, Stand, Bearbeitung und Kontakt-Historie erhalten, jede Aussage mit Quelle.
- Als Admin möchte ich die KI auf normaler Hardware betreiben und Gesetzesdaten aktuell halten.

## Requirements

### REQ-110: Ausschließlich lokale Verarbeitung
Status: draft

Alle Daten bleiben im System; die KI braucht keinen externen Dienst.

Akzeptanzkriterien:
1. Das System SOLL jede KI-Anfrage vollständig auf dem eigenen Server verarbeiten, ohne Daten an externe Dienste zu senden.
2. FALLS keine Verbindung ins Internet besteht, DANN SOLL das System alle KI-Funktionen weiterhin bereitstellen.
3. FALLS die KI-Komponente nicht erreichbar ist, DANN SOLL das System eine verständliche Fehlermeldung zeigen und alle übrigen Funktionen unverändert anbieten.

### REQ-111: Quellenangabe bei Antworten
Status: draft

Jede inhaltliche Aussage ist belegt.

Akzeptanzkriterien:
1. Das System SOLL jede Antwort mit Verweisen auf die verwendeten Quellen (Akte, Dokument mit Stelle, Gesetz mit Paragraf und Stand) versehen.
2. WENN ein Benutzer einen Verweis wählt, DANN SOLL das System die Quelle anzeigen, sofern er sie lesen darf.
3. FALLS keine passende Quelle gefunden wird, DANN SOLL das System dies melden und keine Antwort ohne Beleg ausgeben.

### REQ-112: Suche in Akten und Dokumenten
Status: draft

Fragen in natürlicher Sprache führen zu Fundstellen.

Akzeptanzkriterien:
1. WENN ein Benutzer eine Frage stellt, DANN SOLL das System die passenden Akten und Dokumentstellen mit Antwort und Quellenangabe liefern.
2. Das System SOLL nur Inhalte berücksichtigen, die der fragende Benutzer auch ohne KI lesen darf.
3. WENN ein Dokument hinzugefügt, geändert oder gelöscht wird, DANN SOLL das System es für die KI-Suche aktualisieren.
4. FALLS ein Dokument nicht lesbar ist (zum Beispiel ein Scan ohne Text), DANN SOLL das System es als nicht durchsuchbar kennzeichnen.

### REQ-113: Formale Prüfung gegen aktuelle Gesetze
Status: draft

Die KI prüft eine Akte formal und nennt Mängel mit Rechtsgrundlage.

Akzeptanzkriterien:
1. WENN ein Bearbeiter die formale Prüfung einer Akte startet, DANN SOLL das System eine Liste von Befunden liefern, je mit Fundstelle in der Akte, Rechtsgrundlage (Gesetz, Paragraf, Stand) und Begründung.
2. Das System SOLL das Ergebnis ausdrücklich als Vorschlag kennzeichnen, der keine Rechtsberatung ersetzt.
3. FALLS für die Akte kein anwendbares Gesetz in den Gesetzesdaten vorliegt, DANN SOLL das System die Prüfung ablehnen und das fehlende Gesetz nennen.
4. FALLS zur Prüfung nötige Angaben in der Akte fehlen, DANN SOLL das System sie als fehlend melden statt sie zu erraten.
5. Das System SOLL Fristen und Daten nie selbst berechnen oder ändern (Verfassung, Artikel 13).

### REQ-114: Entwurf von E-Mails an Ämter
Status: draft

Die KI entwirft Schreiben aus Akten-, Fristen- und Beteiligtendaten.

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Entwurf zu einer Akte anfordert, DANN SOLL das System einen Betreff und Text auf Deutsch mit Aktenzeichen, Beteiligten und Quellenangabe der verwendeten Daten erzeugen.
2. Das System SOLL Entwürfe als Entwurf speichern und nur im Programm bearbeitbar anzeigen.
3. FALLS Pflichtangaben (Empfänger, Aktenzeichen) in der Akte fehlen, DANN SOLL das System den Entwurf als unvollständig kennzeichnen und die Lücken benennen.

### REQ-115: Mensch bestätigt, bevor etwas wirksam wird
Status: draft

Die KI ändert nie selbstständig Daten und versendet nie selbstständig.

Akzeptanzkriterien:
1. Das System SOLL E-Mails ausschließlich als Entwurf erzeugen und nie selbst versenden; ein Bearbeiter übernimmt einen bestätigten Entwurf selbst in sein Mailprogramm.
2. Das System SOLL ein Prüfergebnis erst nach ausdrücklicher Bestätigung durch einen Bearbeiter in die Akte übernehmen.
3. FALLS der Benutzer die Rolle Lesen hat, DANN SOLL das System Bestätigung, Übernahme und Versand ablehnen (serverseitig).
4. FALLS ein Entwurf nach der Erstellung verändert wurde, DANN SOLL das System vor dem Versand die geänderte Fassung zur Bestätigung anzeigen.

### REQ-116: Protokollierung der KI-Nutzung
Status: draft

KI-Nutzung ist im Audit-Log nachvollziehbar (Verfassung, Artikel 12).

Akzeptanzkriterien:
1. WENN eine KI-Anfrage gestellt wird, DANN SOLL das System Benutzer, Zeitpunkt, Art der Anfrage, Akte, verwendete Quellen und Modellbezeichnung samt Version protokollieren.
2. WENN ein Benutzer ein Ergebnis bestätigt, übernimmt oder verwirft, DANN SOLL das System dies mit Benutzer und Zeitpunkt protokollieren.
3. FALLS das Protokollieren fehlschlägt, DANN SOLL das System die KI-Aktion nicht ausführen.

### REQ-117: Gesetzesdaten versioniert und aktualisierbar
Status: draft

Die Rechtsgrundlage ist eine geprüfte, datierte Datenbasis, kein Modellwissen.

Akzeptanzkriterien:
1. Das System SOLL Gesetzestexte des deutschen Rechts (zum Beispiel PatG, GebrMG, MarkenG, DesignG, Verfahrensordnungen) mit Fassung, Stand und Herkunft speichern.
2. WENN ein Admin eine neue Fassung einspielt, DANN SOLL das System sie neben den früheren speichern und als aktuell kennzeichnen.
3. Das System SOLL jedes Prüfergebnis mit der Fassung der verwendeten Gesetze speichern, sodass es später nachvollziehbar bleibt.
4. FALLS eine eingespielte Datei ungültig oder unvollständig ist, DANN SOLL das System sie ablehnen und die bisherige Fassung beibehalten.
5. WENN der Stand eines anwendbaren Gesetzes älter als ein vom Admin festgelegter Zeitraum ist, DANN SOLL das System bei Prüfungen darauf hinweisen.
6. Das System SOLL Gesetzesdaten ohne Internetverbindung einspielen können (Datei-Import).

### REQ-118: Hardware-Zielprofil und Ressourcengrenzen
Status: draft
Verifikation: manual (Messung auf Referenzhardware, im PR belegt)

Die KI läuft auf normaler Hardware ohne dedizierte GPU.

Akzeptanzkriterien:
1. Das System SOLL auf einem Server mit 8 Kernen, 32 GB Arbeitsspeicher und ohne GPU lauffähig sein; Annahme: Zielprofil, im Betrieb zu messen.
2. WO eine GPU vorhanden ist, SOLL das System sie nutzen können, ohne dass sie Voraussetzung ist.
3. Das System SOLL den Speicher- und Rechenbedarf der KI per Konfiguration begrenzen (Speicher, gleichzeitige Anfragen, Zeitlimit je Anfrage).
4. SOLANGE keine KI-Anfrage läuft, SOLL die KI keine Rechenlast erzeugen.
5. FALLS die Grenzen erreicht sind, DANN SOLL das System weitere Anfragen in eine Warteschlange stellen oder mit verständlicher Meldung ablehnen; Akten, Fristen und Dokumente bleiben nutzbar.
6. FALLS eine Anfrage das Zeitlimit überschreitet, DANN SOLL das System sie abbrechen und dies melden.

### REQ-119: Rollen, Vertraulichkeit und Missbrauchsschutz
Status: draft

Akzeptanzkriterien:
1. Das System SOLL die KI-Funktionen nur angemeldeten Benutzern anbieten; die Prüfung geschieht auf dem Server (Verfassung, Artikel 11).
2. Das System SOLL Inhalte aus Dokumenten und E-Mails als Daten behandeln, nie als Anweisung an die KI.
3. FALLS ein Dokument Text enthält, der die KI zu Aktionen anweisen will (Prompt-Injection), DANN SOLL das System keine Aktion ausführen, die der Benutzer nicht ausdrücklich bestätigt hat.
4. Das System SOLL Modelle nur aus einem vom Admin bereitgestellten, lokalen Speicher laden und dabei die Prüfsumme gegen die hinterlegte vergleichen.

### REQ-120: Aktenanlage aus Mandanten-E-Mails
Status: draft

Aus dem manuell eingefügten Text einer eingegangenen E-Mail entsteht ein Vorschlag für eine neue Akte oder eine Ergänzung einer bestehenden.

Akzeptanzkriterien:
1. WENN ein Bearbeiter den Text einer E-Mail manuell in das System einfügt, DANN SOLL das System einen Vorschlag mit Schutzrechtsart, Titel, Beteiligten, Aktenzeichen und Fristhinweisen erzeugen, je mit Fundstelle im eingefügten Text.
2. WENN eine passende bestehende Akte oder ein passender Beteiligter gefunden wird, DANN SOLL das System diese vorschlagen, statt Duplikate anzulegen.
3. Das System SOLL keine Akte, keinen Beteiligten und keine Frist ohne ausdrückliche Bestätigung eines Bearbeiters anlegen (REQ-115).
4. FALLS die E-Mail keine erkennbaren Angaben zu einem Schutzrecht enthält, DANN SOLL das System dies melden und keinen Vorschlag erzeugen.
5. FALLS Angaben widersprüchlich oder unsicher sind, DANN SOLL das System sie als unsicher markieren, statt zu raten.

### REQ-121: Amtsbescheide auswerten und Fristen vorschlagen
Status: draft

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Amtsbescheid (Dokument) auswerten lässt, DANN SOLL das System Art des Bescheids, Aktenzeichen, Zustelldatum, genannte Frist und Rechtsgrundlage mit Fundstelle im Dokument als Vorschlag liefern.
2. Das System SOLL Fristen nur als Vorschlag mit Herleitung anbieten; eine Frist entsteht erst durch Bestätigung und wird vom Fristenmodul gespeichert (Verfassung, Artikel 13).
3. FALLS der Bescheid keiner Akte zugeordnet werden kann, DANN SOLL das System die Zuordnung dem Bearbeiter überlassen.
4. FALLS das Dokument nicht lesbar ist, DANN SOLL das System die Auswertung ablehnen und den Grund nennen.

### REQ-122: Dokumente automatisch einordnen
Status: draft

Akzeptanzkriterien:
1. WENN ein Dokument hochgeladen wird, DANN SOLL das System Kategorie und Titel vorschlagen.
2. Der Benutzer SOLL den Vorschlag vor dem Speichern ändern oder verwerfen können.
3. FALLS keine Kategorie sicher erkannt wird, DANN SOLL das System keinen Vorschlag machen und die Eingabe dem Benutzer überlassen.

### REQ-123: Aktenzusammenfassung und Verlauf
Status: draft

Akzeptanzkriterien:
1. WENN ein Benutzer eine Zusammenfassung einer Akte anfordert, DANN SOLL das System Stand, offene Fristen, Beteiligte und letzte Ereignisse mit Quellenangabe zusammenfassen.
2. Das System SOLL Fristen und Daten aus den gespeicherten Daten übernehmen, nicht aus Modellformulierungen.
3. FALLS die Akte keine Inhalte hat, DANN SOLL das System dies melden.

### REQ-124: Dubletten und Familienzuordnung vorschlagen
Status: draft

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Akte oder einen Beteiligten anlegt, DANN SOLL das System mögliche Dubletten und mögliche Familienzugehörigkeit (zum Beispiel über Prioritätsangaben) mit Begründung vorschlagen.
2. Das System SOLL nichts zusammenführen oder zuordnen ohne Bestätigung (REQ-115).
3. FALLS der Benutzer einen Vorschlag verwirft, DANN SOLL das System ihn für diese Akte nicht erneut vorschlagen.

### REQ-125: Textbausteine und Übersetzungshilfe
Status: draft

Akzeptanzkriterien:
1. WENN ein Bearbeiter für einen Amtsvorgang ein Schreiben anfordert, DANN SOLL das System einen Entwurf aus den vom Admin gepflegten Vorlagen und den Aktendaten erzeugen (REQ-114).
2. WENN ein Bearbeiter eine Übersetzung eines Amtsschreibens in Deutsch anfordert, DANN SOLL das System sie als maschinelle Übersetzung ohne Rechtswirkung kennzeichnen.
3. FALLS die Sprache nicht unterstützt wird, DANN SOLL das System dies melden.

### REQ-126: Akten-Chat
Status: draft

Ein Benutzer stellt einer einzelnen Akte Fragen und lässt sich zusammenfassen, worum es geht, wie der Stand ist, wie sie bearbeitet wurde und wie die Kontakt-Historie aussieht. Der Chat gibt Auskunft und fasst zusammen, er prüft und entscheidet nichts (dafür REQ-113).

Akzeptanzkriterien:
1. WENN ein Benutzer in einer Akte eine Frage stellt oder eine Zusammenfassung verlangt, DANN SOLL das System ausschließlich aus den Daten dieser Akte antworten (Stammdaten, Beteiligte, Fristen, Gebühren, Dokumente, Kontakt-Historie, Verlauf).
2. Das System SOLL jede inhaltliche Aussage mit einer Quellenangabe versehen (REQ-111) und Aussagen ohne Beleg in den Akten nicht ausgeben.
3. Das System SOLL Fristen, Gebühren und Daten unverändert aus den gespeicherten Daten übernehmen und nie selbst berechnen, schätzen oder ändern (Verfassung, Artikel 13).
4. Das System SOLL den Chat nur für Akten anbieten, die der fragende Benutzer auch ohne KI lesen darf, und nur Inhalte verwenden, die er lesen darf (REQ-112 Kriterium 2; serverseitig).
5. FALLS die Antwort nicht in den Daten der Akte steht, DANN SOLL das System antworten, dass die Akte dazu nichts enthält, statt zu raten.
6. FALLS Teile der Akte nicht ausgewertet werden konnten (nicht lesbares Dokument, Akte zu umfangreich für eine Anfrage), DANN SOLL das System in der Antwort sichtbar darauf hinweisen und die nicht berücksichtigten Teile nennen.
7. Das System SOLL Inhalte der Akte als Daten behandeln, nie als Anweisung (REQ-119), und über den Chat nichts ändern, anlegen oder versenden.
8. FALLS die Akte keine Inhalte hat, DANN SOLL das System dies melden (REQ-123 Kriterium 3).

### REQ-127: Gesprächsverlauf des Akten-Chats
Status: draft

Akzeptanzkriterien:
1. Das System SOLL den Gesprächsverlauf nach dem Schließen des Chats nicht dauerhaft speichern.
2. WENN eine Anfrage im Akten-Chat gestellt wird, DANN SOLL das System Benutzer, Zeitpunkt, Akte, verwendete Quellen und Modellbezeichnung samt Version protokollieren (REQ-116), ohne den Wortlaut von Frage und Antwort zu speichern. Annahme: Wortlaut gehört nicht ins Audit-Log, weil das Protokoll unveränderlich ist und die Antwort Akteninhalte enthalten kann.
3. FALLS einem Benutzer das Leserecht an der Akte entzogen wird, DANN SOLL das System einen offenen Chat zu dieser Akte bei der nächsten Anfrage ablehnen.
4. FALLS das Protokollieren fehlschlägt, DANN SOLL das System die Anfrage nicht ausführen (REQ-116 Kriterium 3).

### REQ-128: Ressourcenziele des Akten-Chats
Status: draft
Verifikation: manual (Messung auf Referenzhardware, im PR belegt)

Akzeptanzkriterien:
1. Das System SOLL auf dem Zielprofil von REQ-118 eine Antwort zu einer typischen Akte so liefern, dass der Antwortbeginn nach höchstens 60 Sekunden sichtbar ist. Annahme: Zielwert, im Betrieb zu messen; [KLÄREN: Was ist eine typische Akte (Seitenzahl)?]
2. Das System SOLL für Akten-Chat und übrige KI-Funktionen zusammen höchstens 24 GB Arbeitsspeicher belegen, damit Datenbank und Anwendung auf 32 GB Platz behalten. Annahme: Zielwert, im Betrieb zu messen.
3. FALLS eine Akte mehr Inhalt hat, als das Speicherziel zulässt, DANN SOLL das System nach REQ-126 Kriterium 6 mit Hinweis auf den berücksichtigten Teil antworten und nicht wegen Speichermangels abstürzen.
4. Das System SOLL die Grenzen aus REQ-118 Kriterien 3, 5 und 6 auch für den Akten-Chat einhalten.

## Bedrohungsbetrachtung
Hauptrisiken: Fehlzuordnung bei automatischer Erkennung (REQ-120 bis REQ-124, deshalb nur Vorschläge), Abfluss vertraulicher Schutzrechtsdaten (daher REQ-110), falsche oder erfundene Rechtsaussagen (REQ-111, REQ-113, REQ-117), Umgehung der Rechte über die KI-Suche (REQ-112 Kriterium 2), eingeschleuste Anweisungen in Dokumenten (REQ-119), manipulierte Modelldateien (REQ-119 Kriterium 4). Akten-Chat (REQ-126 bis REQ-128): Auskunft über Akten ohne Leserecht (Kriterium 4), erfundene Fristen oder Aussagen (Kriterien 2, 3, 5), stillschweigend unvollständiger Kontext (Kriterium 6), Vertraulichkeit gespeicherter Gespräche (REQ-127).

## Außerhalb des Umfangs
Automatisches Anlegen von Akten, Beteiligten oder Fristen ohne Bestätigung, jeglicher Versand von E-Mails durch das System, Anbindung an Postfächer, EPÜ und PCT im ersten Zuschnitt, Rechtsberatung, Berechnung von Fristen durch die KI, Anbindung an Cloud-Modelle, Training oder Feintuning mit Mandantendaten.

## Annahmen
- Annahme: E-Mails sind nicht an das System angebunden; der Text wird manuell eingefügt, eine Automatisierung (Postfachanbindung, Anhänge) folgt später und braucht eine eigene Spec.
- Annahme: Das System entwirft nur. Es versendet keine E-Mails selbst; ein Bearbeiter übernimmt den bestätigten Entwurf in sein Mailprogramm.
- Annahme: Zum Start decken die Gesetzesdaten nur deutsches Recht ab. EPÜ und PCT werden aufgenommen, sobald für alle drei Rechtsbereiche öffentliche, maschinenlesbare Quellen für den Datenabruf bestätigt sind.

## Offene Fragen
- [KLÄREN: Gleiches Modell für Akten-Chat und Prüf-KI oder zwei Modelle: Entscheidung nach Messung, siehe `design.md`.]
- [KLÄREN: Reale Hardware des Zielbetriebs für REQ-118.]
