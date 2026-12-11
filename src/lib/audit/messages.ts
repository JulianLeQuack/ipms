// Meldungstexte des Audit-Logs (Art. 14: Deutsch).
export const MELDUNG_AUDIT = {
  keineEintraege: "Keine Einträge gefunden.",
  keineAenderungen: "Keine Änderungen protokolliert.",
  objektNichtGefunden: "Das Objekt wurde nicht gefunden.",
  vonUngueltig:
    "Das Datum im Feld „Von“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
  bisUngueltig:
    "Das Datum im Feld „Bis“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
  zeitraumUmgekehrt: "Das Anfangsdatum liegt nach dem Enddatum.",
  objekttypUnbekannt: "Unbekannter Objekttyp.",
  benutzerUnbekannt: "Der gewählte Benutzer existiert nicht.",
  nichtProtokolliert:
    "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.",
  startAbbruch: "Der Protokolleintrag zum ersten Admin konnte nicht gespeichert werden.",
  ungueltigeEingabe: "ungültige Eingabe",
  system: "System",
} as const;
