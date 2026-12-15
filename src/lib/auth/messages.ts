// Alle Meldungstexte der Anmeldung und Benutzerverwaltung (Art. 14: Deutsch).
export const MELDUNG = {
  anmeldungFehlgeschlagen:
    "Anmeldung fehlgeschlagen. E-Mail-Adresse oder Passwort ist falsch, oder die Anmeldung ist nach mehreren Fehlversuchen vorübergehend gesperrt.",
  anmeldungTechnisch:
    "Die Anmeldung ist derzeit nicht möglich. Bitte versuchen Sie es später erneut.",
  dienstNichtVerfuegbar:
    "Der Dienst ist vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.",
  emailUngueltig: "Die E-Mail-Adresse ist ungültig.",
  emailVergeben: "Diese E-Mail-Adresse ist bereits vergeben.",
  rolleUngueltig: "Bitte eine gültige Rolle wählen.",
  passwortZuKurz: "Das Passwort muss mindestens 12 Zeichen lang sein.",
  passwortGleich: "Das neue Passwort muss sich vom bisherigen unterscheiden.",
  passwortwechselNichtNoetig: "Ein Passwortwechsel ist derzeit nicht erforderlich.",
  letzterAdmin: "Der letzte aktive Admin kann nicht deaktiviert oder herabgestuft werden.",
  benutzerNichtGefunden: "Benutzer nicht gefunden.",
  keineBerechtigung: "Keine Berechtigung für diese Seite.",
  aktuellesPasswortFehlt: "Bitte geben Sie Ihr aktuelles Passwort ein.",
  aktuellesPasswortFalsch: "Das aktuelle Passwort ist falsch.",
  passwortwechselGesperrt:
    "Das Passwort kann nach mehreren Fehlversuchen vorübergehend nicht geändert werden. Bitte versuchen Sie es später erneut.",
  passwortGeaendert: "Ihr Passwort wurde geändert. Ihre anderen Sitzungen wurden beendet.",
  passwortZurueckgesetzt:
    "Das Passwort wurde zurückgesetzt. Die Person muss es bei der nächsten Anmeldung ändern.",
  eigenesPasswortZuruecksetzen: "Ihr eigenes Passwort ändern Sie unter „Mein Konto“.",
} as const;

// Antworten der Datenschnittstelle (JSON, Feld "fehler")
export const API_FEHLER = {
  nichtAngemeldet: "Nicht angemeldet.",
  passwortwechsel: "Passwortwechsel erforderlich.",
  keineBerechtigung: "Keine Berechtigung.",
  nichtVerfuegbar: "Dienst vorübergehend nicht verfügbar.",
} as const;
