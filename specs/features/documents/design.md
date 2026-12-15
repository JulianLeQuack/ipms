# Design: Dokumente pro Akte

## Aufbau
- Tabelle `documents` (Migration 0008): Akte, Titel, Kategorie, Anzeigename, Größe, Speicherschlüssel, Benutzer, Zeitpunkt. Die Datei selbst liegt im Dateisystem unter `IPMS_DOCUMENTS_DIR` (Standard `./data/documents`, im Container `/data/documents` als Volume `ipms-docs`).
- Speichername ist ein zufälliger Schlüssel (UUID); der Nutzername der Datei wird nie für einen Pfad verwendet.
- `src/lib/documents/`: `validation.ts` (Titel, Kategorie, Dateiname, Typ- und Größenprüfung), `storage.ts` (Dateisystem), `documents.ts` (Anlegen, Auflisten, Laden, Löschen mit Audit).
- Hochladen und Löschen als Server Actions; Herunterladen als Route Handler `GET /api/dokumente/[id]` mit `requireApiRole`.

## Ablauf
- Hochladen: validieren, Datei schreiben, dann Transaktion (Eintrag plus Audit). Schlägt sie fehl, wird die Datei wieder entfernt (REQ-050, 4, 8).
- Löschen: Transaktion (Eintrag löschen plus Audit), nach dem Commit Datei entfernen. Ein verwaister Rest wird protokolliert, nicht still verschluckt.

## Bedrohungsbetrachtung (Art. 8, 11)
- Pfadmanipulation: Speicherschlüssel serverseitig erzeugt, Anzeigename von Pfadanteilen und Steuerzeichen bereinigt.
- Getarnte Dateien: Endung muss auf der Liste stehen und die ersten Bytes müssen zum Typ passen (Text: keine Nullbytes). Der Inhaltstyp der Antwort kommt aus der Endung, nie vom Client.
- Aktive Inhalte: Auslieferung immer mit `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` und `Content-Security-Policy: sandbox`.
- Größe: 25 MB je Datei; Next.js begrenzt Server-Action-Body und Proxy-Puffer standardmäßig auf 1 MB bzw. 10 MB und wird dafür auf 26 MB angehoben (`experimental.serverActions.bodySizeLimit`, `experimental.proxyClientMaxBodySize`). Das Formular prüft die Größe zusätzlich vor dem Senden.
- Zugriff: nur angemeldete Benutzer; Schreiben nur Admin und Bearbeiter, serverseitig.

## Ansicht (REQ-053)
- Ansichtsseite `/dokumente/[id]` (Server-Komponente, kein Client-JavaScript, daher kein Bundle-Zuwachs): Bild per `<img>`, PDF per `<iframe>`, Text serverseitig gelesen (bis 1 MB) und als Text in `<pre>` ausgegeben. Ansehbar sind `application/pdf`, `image/*`, `text/plain`.
- Route Handler `GET /api/dokumente/[id]/ansicht` liefert Bild und PDF `inline`, mit `nosniff`, `Cache-Control: no-store` und gesetztem Inhaltstyp aus der Endung. Bilder mit `Content-Security-Policy: sandbox`, PDF mit `default-src 'none'; frame-ancestors 'self'` (`sandbox` blockiert Chromes PDF-Viewer) und `X-Frame-Options: SAMEORIGIN`; nur diese Route darf von der eigenen Anwendung eingebettet werden.
- Zugriffsprüfung und Lesen wie beim Download. Wie dort wird das Ansehen nicht protokolliert (nur Änderungen, Art. 12).
- Word/Excel: keine Umwandlung ohne schwere Abhängigkeit; Download bleibt.

## Tests
Unit: Validierung (Namen, Typ, Größe). Integration: gegen echte Datenbank und echtes Dateisystem (Temp-Verzeichnis). Akzeptanz: ein Ablauf (hochladen, Fehler, herunterladen, löschen).
