// Gemeinsame Bausteine für paginierte, sortierbare Listen (REQ-134).

export const SEITENGROESSE = 50;
const MAX_SEITE = 1_000_000;

export type Richtung = "asc" | "desc";
export type Sortierung = { schluessel: string; richtung: Richtung };

export type Seite<T> = {
  zeilen: T[];
  gesamt: number;
  seite: number;
  seitenzahl: number;
  sortierung: Sortierung;
};

/** Ungültige oder fehlende Seitenzahlen ergeben Seite 1 (REQ-134, 4). */
export function parseSeite(wert: unknown): number {
  if (typeof wert !== "string" || !/^[0-9]{1,7}$/.test(wert)) return 1;
  const n = Number(wert);
  return n >= 1 && n <= MAX_SEITE ? n : 1;
}

/** Nur erlaubte Spalten sortieren; sonst gilt die Standardsortierung (REQ-134, 4). */
export function parseSortierung(
  raw: { sortierung?: unknown; richtung?: unknown },
  erlaubt: readonly string[],
  standard: Sortierung,
): Sortierung {
  const schluessel = typeof raw.sortierung === "string" ? raw.sortierung : "";
  if (!erlaubt.includes(schluessel)) return standard;
  const richtung: Richtung =
    raw.richtung === "desc"
      ? "desc"
      : raw.richtung === "asc"
        ? "asc"
        : standard.schluessel === schluessel
          ? standard.richtung
          : "asc";
  return { schluessel, richtung };
}

/** Liegt die Seite hinter der letzten, fällt die Liste auf Seite 1 zurück (REQ-134, 4). */
export function seitenInfo(gesamt: number, angefragt: number) {
  const seitenzahl = Math.max(1, Math.ceil(gesamt / SEITENGROESSE));
  const seite = angefragt > seitenzahl ? 1 : angefragt;
  return { seite, seitenzahl, offset: (seite - 1) * SEITENGROESSE };
}

/** Baut einen Listenlink: bestehende Parameter bleiben, `aenderung` überschreibt (leer = entfernen). */
export function listenLink(
  basis: string,
  aktuell: Record<string, string>,
  aenderung: Record<string, string>,
): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...aktuell, ...aenderung })) {
    if (v !== "") p.set(k, v);
  }
  const q = p.toString();
  return q ? `${basis}?${q}` : basis;
}

export function paginiere<T>(
  zeilen: T[],
  gesamt: number,
  seite: number,
  seitenzahl: number,
  sortierung: Sortierung,
): Seite<T> {
  return { zeilen, gesamt, seite, seitenzahl, sortierung };
}
