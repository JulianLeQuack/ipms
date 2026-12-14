import { MELDUNG_AUDIT } from "./messages";

export type ProtokollFilter = {
  benutzerId: number | null;
  /** Betroffenes Konto: Einträge mit Objekttyp "user" und dieser Objekt-ID. */
  kontoId?: number | null;
  objektTyp: string | null;
  von: string | null;
  bis: string | null;
};

type Roh = Record<"benutzer" | "konto" | "typ" | "von" | "bis", string>;
type Params = Record<string, string | string[] | undefined>;

const MAX_INT = 2_147_483_647;
const MAX_BIGINT = 9_223_372_036_854_775_807n;

/** "TT.MM.JJJJ" → "JJJJ-MM-TT", sonst null. */
export function parseGermanDate(s: string): string | null {
  const m = /^([0-9]{2})\.([0-9]{2})\.([0-9]{4})$/.exec(s.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] as number;
  if (day > days) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Seitenmarke: 1 bis 19 Ziffern, ohne führende 0, höchstens 2^63-1. */
export function parseCursor(v: unknown): string | null {
  if (typeof v !== "string" || !/^[1-9][0-9]{0,18}$/.test(v)) return null;
  return BigInt(v) <= MAX_BIGINT ? v : null;
}

export function parseProtokollFilter(
  params: Params,
  bekannteTypen: readonly string[],
): { ok: true; filter: ProtokollFilter; roh: Roh } | { ok: false; fehler: string[]; roh: Roh } {
  const multi = new Set<string>();
  const text = (key: string): string => {
    const v = params[key];
    if (Array.isArray(v)) {
      multi.add(key);
      return v.join(",");
    }
    return v ?? "";
  };
  const roh: Roh = {
    benutzer: text("benutzer"),
    konto: text("konto"),
    typ: text("typ"),
    von: text("von"),
    bis: text("bis"),
  };
  const fehler: string[] = [];
  const filter: ProtokollFilter = {
    benutzerId: null,
    kontoId: null,
    objektTyp: null,
    von: null,
    bis: null,
  };

  const benutzer = roh.benutzer.trim();
  if (multi.has("benutzer")) fehler.push(MELDUNG_AUDIT.benutzerUnbekannt);
  else if (benutzer !== "") {
    if (/^[0-9]{1,10}$/.test(benutzer) && Number(benutzer) <= MAX_INT && Number(benutzer) >= 0) {
      filter.benutzerId = Number(benutzer);
    } else fehler.push(MELDUNG_AUDIT.benutzerUnbekannt);
  }

  const konto = roh.konto.trim();
  if (multi.has("konto")) fehler.push(MELDUNG_AUDIT.benutzerUnbekannt);
  else if (konto !== "") {
    if (/^[0-9]{1,10}$/.test(konto) && Number(konto) <= MAX_INT && Number(konto) >= 0) {
      filter.kontoId = Number(konto);
    } else fehler.push(MELDUNG_AUDIT.benutzerUnbekannt);
  }

  const typ = roh.typ.trim();
  if (multi.has("typ")) fehler.push(MELDUNG_AUDIT.objekttypUnbekannt);
  else if (typ !== "") {
    if (bekannteTypen.includes(typ)) filter.objektTyp = typ;
    else fehler.push(MELDUNG_AUDIT.objekttypUnbekannt);
  }

  let vonOk = true;
  let bisOk = true;
  if (multi.has("von")) vonOk = false;
  else if (roh.von.trim() !== "") {
    filter.von = parseGermanDate(roh.von);
    vonOk = filter.von !== null;
  }
  if (multi.has("bis")) bisOk = false;
  else if (roh.bis.trim() !== "") {
    filter.bis = parseGermanDate(roh.bis);
    bisOk = filter.bis !== null;
  }
  if (!vonOk) fehler.push(MELDUNG_AUDIT.vonUngueltig);
  if (!bisOk) fehler.push(MELDUNG_AUDIT.bisUngueltig);
  if (vonOk && bisOk && filter.von !== null && filter.bis !== null && filter.von > filter.bis) {
    fehler.push(MELDUNG_AUDIT.zeitraumUmgekehrt);
  }

  return fehler.length > 0 ? { ok: false, fehler, roh } : { ok: true, filter, roh };
}
