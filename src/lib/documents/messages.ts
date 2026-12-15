// Meldungstexte der Dokumente (Art. 14: Deutsch).
export const MELDUNG_DOKUMENTE = {
  dateiFehlt: "Bitte eine Datei auswählen.",
  dateiLeer: "Die Datei ist leer.",
  dateiZuGross: "Die Datei ist größer als 25 MB.",
  typUnerlaubt:
    "Dieser Dateityp ist nicht erlaubt. Erlaubt sind PDF, Word, Excel, Bilder (PNG, JPG, GIF) und Text.",
  inhaltPasstNicht: "Der Inhalt der Datei passt nicht zur Dateiendung.",
  dateinameUngueltig: "Der Dateiname ist ungültig.",
  titelFehlt: "Bitte einen Titel angeben.",
  titelZuLang: "Der Titel darf höchstens 200 Zeichen lang sein.",
  kategorieUngueltig:
    "Bitte die Kategorie wählen: Anmeldeunterlagen, Amtsbescheid, Korrespondenz oder Sonstiges.",
  speichernFehlgeschlagen:
    "Die Datei konnte nicht gespeichert werden. Bitte versuchen Sie es später erneut.",
  akteNichtGefunden: "Akte nicht gefunden.",
  dokumentNichtGefunden: "Dokument nicht gefunden.",
  nichtAnsehbar: "Dieses Dokument kann nicht im Browser angezeigt werden. Bitte herunterladen.",
  textGekuerzt:
    "Die Datei ist größer als 1 MB, es wird nur der Anfang gezeigt. Den ganzen Inhalt gibt es per Download.",
} as const;
