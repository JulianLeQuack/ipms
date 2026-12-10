# IPMS

IP-Management-System zur Verwaltung von Schutzrechten (Patente, Marken, Gebrauchsmuster, Designs).

## Lokal starten
1. `make setup`
2. Datenbank: `make db-up` (PostgreSQL per Docker Compose, nur auf 127.0.0.1) oder einen eigenen PostgreSQL-Server nutzen.
3. Umgebungsvariablen setzen (Vorlage: `.env.example`): `DATABASE_URL`, beim allerersten Start `IPMS_ADMIN_EMAIL` und `IPMS_ADMIN_PASSWORD` (mindestens 12 Zeichen). Der erste Admin muss das Passwort bei der ersten Anmeldung ändern. Gibt es schon einen Admin, werden die beiden Variablen nicht gebraucht.
4. `npm run dev` bzw. nach `make build` `npm start`.

Für lokales HTTP ohne TLS kann `IPMS_COOKIE_SECURE=false` gesetzt werden (nur Entwicklung). Betrieb hinter einem Reverse Proxy: Der Proxy muss `Host` und `X-Forwarded-Host` selbst setzen, und die App darf nur über ihn erreichbar sein.
