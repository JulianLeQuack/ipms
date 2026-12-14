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

/** Prüft und bereinigt die Formularwerte (REQ-020). Liefert den ersten Fehler. */
export function parsePartyInput(
  input: Record<string, unknown>,
): { ok: true; value: PartyInput } | { ok: false; fehler: string } {
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (name === "") return { ok: false, fehler: M.nameLeer };
  if ([...name].length > NAME_MAX) return { ok: false, fehler: M.nameZuLang };
  const kind = input.kind;
  if (kind !== "person" && kind !== "organisation") return { ok: false, fehler: M.artUngueltig };
  if (!isCountryCode(input.country)) return { ok: false, fehler: M.landUngueltig };
  const address = optionalText(input.address);
  if (address !== null && [...address].length > ANSCHRIFT_MAX) {
    return { ok: false, fehler: M.anschriftZuLang };
  }
  const rawEmail = optionalText(input.email);
  if (rawEmail !== null && !isValidEmail(rawEmail)) {
    return { ok: false, fehler: "Die E-Mail-Adresse ist ungültig." };
  }
  return {
    ok: true,
    value: {
      name,
      kind,
      address,
      country: input.country,
      email: rawEmail === null ? null : normalizeEmail(rawEmail),
    },
  };
}

/** Maskiert die LIKE-Metazeichen, damit der Suchbegriff als gewöhnlicher Text gilt (REQ-021, 4). */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}
