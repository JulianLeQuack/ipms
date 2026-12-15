// Meldungstexte der Akten (Art. 14: Deutsch).
export const MELDUNG_AKTEN = {
  typUngueltig: "Bitte den Typ wählen: Patent, Marke, Gebrauchsmuster oder Design.",
  titelLeer: "Bitte einen Titel angeben.",
  titelZuLang: "Der Titel darf höchstens 300 Zeichen lang sein.",
  landUngueltig: "Bitte ein gültiges Land oder Amt wählen.",
  aktenzeichenZuLang: "Das Aktenzeichen darf höchstens 100 Zeichen lang sein.",
  anmeldedatumUngueltig:
    "Das Anmeldedatum ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
  veroeffentlichungUngueltig:
    "Das Veröffentlichungsdatum ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
  erteilungUngueltig:
    "Das Erteilungsdatum ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
  veroeffentlichungVorAnmeldung:
    "Das Veröffentlichungsdatum darf nicht vor dem Anmeldedatum liegen.",
  aktenzeichenVergeben: "Dieses amtliche Aktenzeichen ist im gewählten Land bereits vergeben.",
  statusUngueltig: "Bitte einen gültigen Status wählen.",
  statusdatumUngueltig:
    "Das Statusdatum ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
  statusdatumZukunft: "Das Statusdatum darf nicht in der Zukunft liegen.",
  statusHinweis: "„angemeldet“ setzt mindestens einen Beteiligten mit der Rolle Anmelder voraus.",
  erloschenNichtAngemeldet:
    "Eine erloschene Akte kann nicht wieder auf „angemeldet“ gesetzt werden.",
  nichtGefunden: "Akte nicht gefunden.",
  nummerUnbekannt: "Es gibt keine Akte mit dieser internen Nummer.",
  selbstZuordnen: "Eine Akte kann nicht ihrer eigenen Familie zugeordnet werden.",
  schonInFamilie: "Diese Akte gehört bereits zu dieser Familie.",
  andereFamilie:
    "Diese Akte gehört bereits zu einer anderen Familie. Bitte sie dort zuerst entfernen.",
  keineFamilie: "Die Akte gehört keiner Familie an.",
  beteiligterNichtGefunden: "Beteiligter nicht gefunden.",
  rolleUngueltig: "Bitte die Rolle wählen: Anmelder, Erfinder, Vertreter oder Mandant.",
  verknuepfungVorhanden: "Dieser Beteiligte ist in dieser Akte bereits mit dieser Rolle verknüpft.",
  verknuepfungNichtGefunden: "Verknüpfung nicht gefunden.",
  keinAnmelder: "Ohne Anmelder kann die Akte nicht auf „angemeldet“ gesetzt werden.",
  keineTreffer: "Keine Akten gefunden.",
} as const;
