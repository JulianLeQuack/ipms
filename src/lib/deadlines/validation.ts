import { parseGermanDate } from "../audit/filter";
import { MELDUNG_FRISTEN as M } from "./messages";

export const ART_TITEL = {
  response: "Erwiderung",
  payment: "Zahlung",
  annual_fee: "Jahresgebühr",
  other: "Sonstige",
} as const;
export type DeadlineKind = keyof typeof ART_TITEL;
export const isDeadlineKind = (v: unknown): v is DeadlineKind =>
  typeof v === "string" && Object.hasOwn(ART_TITEL, v);

export type DeadlineField = "kind" | "dueDate" | "description" | "feeYear" | "amount" | "currency";
export type FieldErrors = Partial<Record<DeadlineField, string>>;

/** Datumswerte sind Kalendertage als "JJJJ-MM-TT"; der Betrag ist ein Dezimaltext mit zwei Stellen. */
export type DeadlineInput = {
  kind: DeadlineKind;
  dueDate: string;
  description: string;
  fee: { year: number; amount: string; currency: string } | null;
};

const BESCHREIBUNG_MAX = 500;
const CURRENCIES: ReadonlySet<string> = new Set(Intl.supportedValuesOf("currency"));

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Akzeptiert JJJJ-MM-TT (Datumsauswahl) und TT.MM.JJJJ; liefert JJJJ-MM-TT oder null. */
export function parseDueDate(value: string): string | null {
  const iso = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(value);
  return parseGermanDate(iso ? `${iso[3]}.${iso[2]}.${iso[1]}` : value);
}

/**
 * Plausibel ist ein Fälligkeitsdatum ab dem 01.01.1900 bis genau 10 Jahre nach heute
 * (REQ-040, 12). Beide Daten als JJJJ-MM-TT; der 29.02. + 10 Jahre ist der 28.02.
 */
export function isPlausibleDueDate(iso: string, today: string): boolean {
  if (iso < "1900-01-01") return false;
  const [y, m, d] = today.split("-") as [string, string, string];
  const jahr = String(Number(y) + 10).padStart(4, "0");
  const grenze = m === "02" && d === "29" ? `${jahr}-02-28` : `${jahr}-${m}-${d}`;
  return iso <= grenze;
}

function parseAmount(text: string): { amount: string } | { fehler: string } {
  if (text === "") return { fehler: M.betragFehlt };
  if (/^-\s*[0-9]/.test(text)) return { fehler: M.betragNegativ };
  const m = /^([0-9]{1,10})(?:[.,]([0-9]{1,2}))?$/.exec(text);
  if (!m) return { fehler: M.betragUngueltig };
  return { amount: `${m[1]}.${(m[2] ?? "").padEnd(2, "0")}` };
}

/** Prüft alle Felder und meldet jeden Fehler beim Feld (REQ-040, 2, 3, 10; REQ-041, 2 bis 4). */
export function parseDeadlineInput(
  input: Record<string, unknown>,
): { ok: true; value: DeadlineInput } | { ok: false; felder: FieldErrors } {
  const felder: FieldErrors = {};
  const kind = isDeadlineKind(input.kind) ? input.kind : null;
  if (kind === null) felder.kind = M.artUngueltig;

  const dueText = str(input.dueDate);
  const dueDate = dueText === "" ? null : parseDueDate(dueText);
  if (dueDate === null) felder.dueDate = dueText === "" ? M.datumFehlt : M.datumUngueltig;

  const description = str(input.description);
  if ([...description].length > BESCHREIBUNG_MAX) felder.description = M.beschreibungZuLang;

  let fee: DeadlineInput["fee"] = null;
  if (kind === "annual_fee") {
    const yearText = str(input.feeYear);
    const year = /^[0-9]{1,2}$/.test(yearText) ? Number(yearText) : 0;
    if (year < 1) felder.feeYear = M.jahrUngueltig;
    const amount = parseAmount(str(input.amount));
    if ("fehler" in amount) felder.amount = amount.fehler;
    const currency = str(input.currency).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency) || !CURRENCIES.has(currency)) {
      felder.currency = M.waehrungUngueltig;
    }
    if (!felder.feeYear && "amount" in amount && !felder.currency) {
      fee = { year, amount: amount.amount, currency };
    }
  }

  if (Object.keys(felder).length > 0 || kind === null || dueDate === null) {
    return { ok: false, felder };
  }
  return { ok: true, value: { kind, dueDate, description, fee } };
}
