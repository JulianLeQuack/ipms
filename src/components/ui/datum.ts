/** Wandelt "JJJJ-MM-TT" in "TT.MM.JJJJ"; alles andere bleibt unverändert (REQ-131). */
export function isoZuDeutsch(wert: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wert);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : wert;
}

/** Wandelt "TT.MM.JJJJ" in "JJJJ-MM-TT" für den Kalender; ungültige Kalendertage ergeben "". */
export function deutschZuIso(wert: string): string {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(wert.trim());
  if (!m) return "";
  const [t, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(j, mo - 1, t));
  if (d.getUTCFullYear() !== j || d.getUTCMonth() !== mo - 1 || d.getUTCDate() !== t) return "";
  return `${String(j).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(t).padStart(2, "0")}`;
}
