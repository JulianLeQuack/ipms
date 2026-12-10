export const APP_NAME = "IPMS";

/** Normalisiert ein Aktenzeichen für Vergleiche: ohne Leerzeichen und Trennzeichen, Großbuchstaben. */
export function normalizeFileNumber(input: string): string {
  return input.replace(/[\s./-]+/g, "").toUpperCase();
}
