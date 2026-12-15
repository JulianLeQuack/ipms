import { countryName, countryOptions, isCountryCode } from "../parties/countries";

/**
 * Regionale und internationale Ämter mit Codes nach WIPO ST.3 (REQ-035). Keiner der Codes ist
 * ein ISO-3166-Ländercode, beide Listen überschneiden sich also nicht.
 */
export const REGIONALE_AEMTER: Readonly<Record<string, string>> = {
  EP: "Europäisches Patentamt",
  EM: "EUIPO",
  WO: "WIPO (international)",
  BX: "Benelux-Amt",
  EA: "Eurasisches Patentamt",
  AP: "ARIPO",
  OA: "OAPI",
};

/** Land oder Amt einer Akte (REQ-030, 5; REQ-035, 1). */
export function isOfficeCode(value: unknown): value is string {
  return (
    isCountryCode(value) ||
    (typeof value === "string" && Object.prototype.hasOwnProperty.call(REGIONALE_AEMTER, value))
  );
}

/** Deutscher Name eines Landes oder Amts (REQ-035, 3). */
export function officeName(code: string): string {
  return REGIONALE_AEMTER[code] ?? countryName(code);
}

export type AmtOption = { code: string; name: string; gruppe: "Ämter" | "Länder" };

/** Auswahl: zuerst die Ämter mit Code, dann alle Länder nach Namen (REQ-035, 2). */
export function officeOptions(): AmtOption[] {
  return [
    ...Object.entries(REGIONALE_AEMTER).map(([code, name]) => ({
      code,
      name: `${name} (${code})`,
      gruppe: "Ämter" as const,
    })),
    ...countryOptions().map((l) => ({ ...l, gruppe: "Länder" as const })),
  ];
}
