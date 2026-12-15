// Meldungstexte der Fristen (Art. 14: Deutsch).
export const MELDUNG_FRISTEN = {
  artUngueltig: "Bitte die Art wählen: Erwiderung, Zahlung, Jahresgebühr oder Sonstige.",
  datumFehlt: "Bitte ein Fälligkeitsdatum angeben.",
  datumUngueltig: "Das Fälligkeitsdatum ist ungültig. Bitte ein gültiges Datum wählen.",
  beschreibungZuLang: "Die Beschreibung darf höchstens 500 Zeichen lang sein.",
  jahrUngueltig: "Das Gebührenjahr muss eine ganze Zahl von 1 bis 99 sein.",
  betragFehlt: "Bitte einen Betrag angeben.",
  betragNegativ: "Der Betrag darf nicht negativ sein.",
  betragUngueltig:
    "Der Betrag ist ungültig. Bitte eine Zahl mit höchstens zwei Nachkommastellen angeben, z. B. 120,50.",
  waehrungUngueltig: "Bitte einen gültigen Währungscode angeben, z. B. EUR.",
  jahrVergeben: "Für diese Akte ist dieses Gebührenjahr bereits erfasst.",
  akteNichtGefunden: "Akte nicht gefunden.",
  fristNichtGefunden: "Frist nicht gefunden.",
  schonErledigt: "Diese Frist ist bereits erledigt.",
  datumZuFern: (datum: string) =>
    `Das Datum ${datum} liegt mehr als 10 Jahre in der Zukunft. Bitte prüfen; wenn es stimmt, erneut „Frist anlegen“ wählen.`,
  datumZuAlt: (datum: string) =>
    `Das Datum ${datum} liegt vor 1900. Bitte prüfen; wenn es stimmt, erneut „Frist anlegen“ wählen.`,
  schonStorniert: "Diese Frist ist bereits storniert.",
  grundFehlt: "Bitte einen Grund für das Stornieren angeben.",
  grundZuLang: "Der Grund darf höchstens 500 Zeichen lang sein.",
} as const;
