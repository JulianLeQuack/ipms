import { isValidEmail, normalizeEmail } from "../auth/validation";
import { isCountryCode } from "./countries";
import { MELDUNG_BETEILIGTE as M } from "./messages";

export type PartyKind = "person" | "organisation";
export const ART_TITEL: Record<PartyKind, string> = {
  person: "Person",
  organisation: "Organisation",
};

export type PartyInput = {
  name: string;
  kind: PartyKind;
  address: string | null;
  country: string;
  email: string | null;
};

const NAME_MAX = 200;
const ANSCHRIFT_MAX = 500;

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

export type PartyFieldErrors = Partial<Record<keyof PartyInput, string>>;

/**
 * Prüft und bereinigt die Formularwerte (REQ-020). Meldet jeden Fehler beim Feld (REQ-132);
 * `fehler` ist der erste davon.
 */
export function parsePartyInput(
  input: Record<string, unknown>,
): { ok: true; value: PartyInput } | { ok: false; fehler: string; felder: PartyFieldErrors } {
  const felder: PartyFieldErrors = {};
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name === "") felder.name = M.nameLeer;
  else if ([...name].length > NAME_MAX) felder.name = M.nameZuLang;
  const kind = input.kind === "person" || input.kind === "organisation" ? input.kind : null;
  if (kind === null) felder.kind = M.artUngueltig;
  const country = isCountryCode(input.country) ? input.country : null;
  if (country === null) felder.country = M.landUngueltig;
  const address = optionalText(input.address);
  if (address !== null && [...address].length > ANSCHRIFT_MAX) {
    felder.address = M.anschriftZuLang;
  }
  const rawEmail = optionalText(input.email);
  if (rawEmail !== null && !isValidEmail(rawEmail)) {
    felder.email = "Die E-Mail-Adresse ist ungültig.";
  }
  if (kind === null || country === null || Object.keys(felder).length > 0) {
    return { ok: false, fehler: Object.values(felder)[0] ?? "", felder };
  }
  return {
    ok: true,
    value: {
      name,
      kind,
      address,
      country,
      email: rawEmail === null ? null : normalizeEmail(rawEmail),
    },
  };
}

/** Maskiert die LIKE-Metazeichen, damit der Suchbegriff als gewöhnlicher Text gilt (REQ-021, 4). */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}
