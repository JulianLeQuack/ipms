# 0003: Login und Sitzungen mit serverseitigen Sitzungen und scrypt

- Status: akzeptiert
- Datum: 2026-12-10
- Betrifft: REQ-001, REQ-002, REQ-003, REQ-004, REQ-005

## Kontext
Das System braucht Anmeldung mit E-Mail und Passwort, Ende der Sitzung nach 8 Stunden Inaktivität, sofortiges Beenden aller Sitzungen beim Deaktivieren eines Kontos (REQ-004, Kriterium 5), Rollen mit serverseitiger Prüfung (Art. 11) und Passwörter nur als Hash mit Salt. Single Sign-on und Zwei-Faktor sind ausgeschlossen. Next.js 16 benennt `middleware.ts` in `proxy.ts` um; Proxy läuft standardmäßig in der Node.js-Laufzeit, die Next.js-Dokumentation rät aber ausdrücklich, Authentifizierung nicht allein im Proxy zu prüfen, weil Server Functions bei geänderten Matchern unbemerkt herausfallen können.

Betrachtete Optionen:
1. **Undurchsichtiges Sitzungs-Token im Cookie, Sitzung in PostgreSQL.**
2. Zustandsloses signiertes/verschlüsseltes Cookie (JWT, iron-session): kein sofortiges Beenden bei Deaktivierung ohne zusätzliche Sperrliste; braucht Schlüsselverwaltung; Inaktivitätsablauf verlangt Neusignieren bei jedem Aufruf.
3. Auth-Bibliothek (Auth.js, Lucia, Better Auth): deckt viel mehr ab als nötig (OAuth, Adapter), zusätzliche Abhängigkeiten und Abstraktion (Art. 7).

Für den Passwort-Hash: scrypt aus `node:crypto` (eingebaut, speicherhart, mit Salt) gegen argon2/bcrypt (native Zusatzpakete).

## Entscheidung
- **Sitzung:** Bei erfolgreicher Anmeldung erzeugt der Server 32 Zufallsbytes (`crypto.randomBytes`), sendet sie base64url-kodiert im Cookie `ipms_session` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure`) und speichert nur den SHA-256-Hash des Tokens mit `user_id`, `created_at` und `last_activity` in der Tabelle `sessions`. Ein Datenbank-Leck liefert so keine benutzbaren Tokens.
- **Inaktivität:** Jede Prüfung der Sitzung setzt `last_activity` auf die aktuelle Zeit, sofern die Sitzung noch lebt (`now - last_activity < 8 h`); sonst wird die Zeile gelöscht und der Aufruf als nicht angemeldet behandelt. Die Zeit liefert die Anwendung (`now: Date` als Parameter), damit Tests die Uhr steuern können.
- **Beenden:** Abmelden löscht die Sitzungszeile und das Cookie; Deaktivieren löscht alle Sitzungszeilen des Benutzers in derselben Transaktion. Zusätzlich prüft jede Sitzungsauflösung `users.active`.
- **`Secure`-Attribut:** standardmäßig gesetzt. Nur für lokalen Betrieb über reines HTTP abschaltbar mit `IPMS_COOKIE_SECURE=false`; das System schreibt dann beim Start eine Warnung ins Protokoll.
- **Passwort-Hash:** `crypto.scrypt` (asynchron) mit N = 2^15, r = 8, p = 1, 64 Byte Schlüssel, 16 Byte Salt aus `crypto.randomBytes`, `maxmem` 64 MiB. Gespeichert als `scrypt$<N>$<r>$<p>$<salt-b64>$<hash-b64>`, damit Parameter später erhöht werden können. Vergleich mit `crypto.timingSafeEqual`.
- **Gegen Benutzer-Enumeration:** eine einheitliche Fehlermeldung für unbekannte E-Mail, falsches Passwort, deaktiviertes und gesperrtes Konto; für unbekannte E-Mail wird gegen einen Dummy-Hash mit denselben Parametern geprüft, damit die Antwortzeit gleich bleibt.
- **Sperre:** Zähler `failed_attempts` und `locked_until` am Benutzer; Entscheidung als reine Funktion, Schreiben unter `SELECT … FOR UPDATE`, damit gleichzeitige Fehlversuche korrekt gezählt werden.
- **Prüfung im Code:** `src/proxy.ts` ist nur Vorfilter (kein Cookie → Umleitung zur Anmeldung bzw. 401 bei `/api/**`), ohne Datenbankzugriff. Die verbindliche Prüfung geschieht in jeder Seite, jedem Layout der Route-Gruppe `(geschuetzt)`, jeder Server Action (auch Abmelden) und jedem Route Handler über die zentrale Funktion `requireRole` bzw. `requireApiRole`. Ein Layout allein genügt nicht, weil es bei clientseitiger Navigation nicht neu gerendert wird. Ein Vertragstest stellt sicher, dass jede solche Datei unter `src/app` (einzige Ausnahme: `/anmeldung`) sie aufruft. Ist die Datenbank nicht erreichbar, wird der Zugriff verweigert (fail closed).
- **CSRF:** Alle ändernden Vorgänge sind Server Actions (nur `POST`, Next.js vergleicht `Origin` mit `Host`) und das Cookie ist `SameSite=Lax`. Route Handler in diesem Feature ändern nichts. Künftige ändernde Route Handler müssen den `Origin`-Header selbst prüfen (Regel im Design).
- **Erster Admin und Migrationen:** `src/instrumentation.ts` (`register`, nur bei `NEXT_RUNTIME === 'nodejs'` und nicht während `next build`, d. h. `NEXT_PHASE !== 'phase-production-build'`) führt Migrationen und das Anlegen des ersten Admins in einer Transaktion unter `pg_advisory_xact_lock` aus. Fehler brechen den Start mit Meldung ab (`process.exit(1)`).
- Keine neue Abhängigkeit über ADR 0002 hinaus.

## Konsequenzen
- Pro Aufruf eines angemeldeten Benutzers ein schreibender Datenbankzugriff (`last_activity`). Für ein Kanzleiteam unkritisch.
- Sitzungen sind sofort widerrufbar; Rollenänderungen wirken beim nächsten Aufruf, weil die Rolle nicht im Cookie steht.
- scrypt kostet pro Anmeldung rund 50 bis 150 ms CPU und 32 MiB Speicher; gleichzeitige Massenanmeldungen können den Server belasten (siehe Bedrohungsbetrachtung im Design).
- Ohne HTTPS funktioniert die Anmeldung nur mit ausdrücklichem Abschalten von `Secure`.
- Eigene Sicherheitslogik muss sorgfältig getestet werden; das Design legt dafür Eigenschafts- und Integrationstests fest.
