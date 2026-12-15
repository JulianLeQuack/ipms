import { parseGermanDate } from "../audit/filter";
import { isCountryCode } from "../parties/countries";
import { MELDUNG_AKTEN as M } from "./messages";

export const TYP_TITEL = {
  patent: "Patent",
  trademark: "Marke",
  utility_model: "Gebrauchsmuster",
  design: "Design",
} as const;
export type CaseType = keyof typeof TYP_TITEL;

export const STATUS_TITEL = {
  in_preparation: "in Vorbereitung",
  filed: "angemeldet",
  granted: "erteilt bzw. eingetragen",
  rejected: "abgelehnt",
  withdrawn: "zurückgenommen",
  lapsed: "erloschen",
} as const;
export type CaseStatus = keyof typeof STATUS_TITEL;

export const ROLLE_TITEL = {
  applicant: "Anmelder",
  inventor: "Erfinder",
  agent: "Vertreter",
  client: "Mandant",
} as const;
export type PartyRole = keyof typeof ROLLE_TITEL;
export const isPartyRole = (v: unknown): v is PartyRole =>
  typeof v === "string" && Object.hasOwn(ROLLE_TITEL, v);

/** Datumswerte sind Kalendertage als "JJJJ-MM-TT", ohne Uhrzeit (Art. 13). */
export type CaseInput = {
  type: CaseType;
  title: string;
  country: string;
  officialNumber: string | null;
  filingDate: string | null;
  publicationDate: string | null;
  grantDate: string | null;
};

const TITEL_MAX = 300;
const AKTENZEICHEN_MAX = 100;

export const isCaseType = (v: unknown): v is CaseType =>
  typeof v === "string" && Object.hasOwn(TYP_TITEL, v);
export const isCaseStatus = (v: unknown): v is CaseStatus =>
  typeof v === "string" && Object.hasOwn(STATUS_TITEL, v);

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** Leer ergibt null (ok), sonst muss ein gültiges Datum TT.MM.JJJJ vorliegen. */
function optionalDate(value: unknown): { ok: true; value: string | null } | { ok: false } {
  const text = optionalText(value);
  if (text === null) return { ok: true, value: null };
  const iso = parseGermanDate(text);
  return iso === null ? { ok: false } : { ok: true, value: iso };
}

/** "JJJJ-MM-TT" → "TT.MM.JJJJ" für die Anzeige (Art. 14). */
export function formatDate(iso: string | null): string {
  if (iso === null) return "";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

export type CaseFieldErrors = Partial<Record<keyof CaseInput, string>>;

/**
 * Prüft und bereinigt die Formularwerte (REQ-030). Meldet jeden Fehler beim Feld (REQ-132);
 * `fehler` ist der erste davon.
 */
export function parseCaseInput(
  input: Record<string, unknown>,
): { ok: true; value: CaseInput } | { ok: false; fehler: string; felder: CaseFieldErrors } {
  const felder: CaseFieldErrors = {};
  const type = isCaseType(input.type) ? input.type : null;
  if (type === null) felder.type = M.typUngueltig;
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title === "") felder.title = M.titelLeer;
  else if ([...title].length > TITEL_MAX) felder.title = M.titelZuLang;
  const country = isCountryCode(input.country) ? input.country : null;
  if (country === null) felder.country = M.landUngueltig;
  const officialNumber = optionalText(input.officialNumber);
  if (officialNumber !== null && [...officialNumber].length > AKTENZEICHEN_MAX) {
    felder.officialNumber = M.aktenzeichenZuLang;
  }
  const filing = optionalDate(input.filingDate);
  if (!filing.ok) felder.filingDate = M.anmeldedatumUngueltig;
  const publication = optionalDate(input.publicationDate);
  if (!publication.ok) felder.publicationDate = M.veroeffentlichungUngueltig;
  const grant = optionalDate(input.grantDate);
  if (!grant.ok) felder.grantDate = M.erteilungUngueltig;
  // ISO-Datumstexte sind lexikografisch vergleichbar.
  if (filing.ok && publication.ok && filing.value && publication.value) {
    if (publication.value < filing.value) felder.publicationDate = M.veroeffentlichungVorAnmeldung;
  }
  if (
    type === null ||
    country === null ||
    !filing.ok ||
    !publication.ok ||
    !grant.ok ||
    Object.keys(felder).length > 0
  ) {
    return { ok: false, fehler: Object.values(felder)[0] ?? "", felder };
  }
  return {
    ok: true,
    value: {
      type,
      title,
      country,
      officialNumber,
      filingDate: filing.value,
      publicationDate: publication.value,
      grantDate: grant.value,
    },
  };
}

export type CaseFilter = {
  text: string;
  type: CaseType | null;
  country: string | null;
  status: CaseStatus | null;
};

/** Unbekannte Filterwerte werden ignoriert (REQ-034, 5). */
export function parseCaseFilter(raw: Record<string, unknown>): CaseFilter {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const country = str(raw.country).toUpperCase();
  return {
    text: str(raw.text),
    type: isCaseType(raw.type) ? raw.type : null,
    country: isCountryCode(country) ? country : null,
    status: isCaseStatus(raw.status) ? raw.status : null,
  };
}
