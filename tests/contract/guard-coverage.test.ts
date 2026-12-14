import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Vertragstest der Prüfregel aus design.md ("Next-Anbindung"): Jede Seite, jedes Layout der
// geschützten Route-Gruppe, jede Datei mit "use server" und jede route.ts unter src/app ruft
// requireRole bzw. requireApiRole auf. Einzige Ausnahme: die Anmeldung.
const APP_DIR = path.resolve("src/app");
const AUSNAHMEN = ["src/app/anmeldung/"];

function walk(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) result.push(full);
  }
  return result;
}

const rel = (file: string) => path.relative(path.resolve("."), file).split(path.sep).join("/");

const GUARD_CALL = /\brequire(Api)?Role\s*\(/;
/** Liegt vor der ersten Anweisung nur Leerraum und Kommentar, und ist sie die Direktive "use server"? */
function startsWithUseServer(source: string): boolean {
  let rest = source;
  for (;;) {
    rest = rest.trimStart();
    if (rest.startsWith("//")) {
      const end = rest.indexOf("\n");
      rest = end === -1 ? "" : rest.slice(end + 1);
    } else if (rest.startsWith("/*")) {
      const end = rest.indexOf("*/");
      if (end === -1) return false;
      rest = rest.slice(end + 2);
    } else {
      break;
    }
  }
  return /^["']use server["']/.test(rest);
}

function isGuarded(file: string): boolean {
  return GUARD_CALL.test(readFileSync(file, "utf8"));
}

function relevantFiles(): string[] {
  return walk(APP_DIR).filter((file) => {
    const r = rel(file);
    const base = path.basename(file);
    if (base === "page.tsx" || base === "route.ts") return true;
    if (base === "layout.tsx" && r.startsWith("src/app/(geschuetzt)/")) return true;
    return startsWithUseServer(readFileSync(file, "utf8"));
  });
}

describe("Prüfregel requireRole / requireApiRole", () => {
  it("REQ-002: [1, 2] die Ausnahmeliste enthält genau die Anmeldung", () => {
    expect(AUSNAHMEN).toEqual(["src/app/anmeldung/"]);
  });

  it("REQ-002: [1, 2] jede Seite, jedes geschützte Layout, jede Action und jede Route prüft den Zugriff", () => {
    const files = relevantFiles().filter((f) => !AUSNAHMEN.some((a) => rel(f).startsWith(a)));
    expect(files.length).toBeGreaterThan(0);
    const unguarded = files.filter((f) => !isGuarded(f)).map(rel);
    expect(unguarded, "Dateien ohne requireRole/requireApiRole").toEqual([]);
  });

  it("REQ-003: [1, 3] die Suche erfasst die erwarteten Dateien (kein leerer Treffer)", () => {
    const found = relevantFiles().map(rel);
    for (const expected of [
      "src/app/(geschuetzt)/layout.tsx",
      "src/app/(geschuetzt)/page.tsx",
      "src/app/(geschuetzt)/benutzer/page.tsx",
      "src/app/(geschuetzt)/benutzer/actions.ts",
      "src/app/(geschuetzt)/keine-berechtigung/page.tsx",
      "src/app/passwort-aendern/page.tsx",
      "src/app/passwort-aendern/actions.ts",
      "src/app/_auth/abmelden.ts",
      "src/app/api/sitzung/route.ts",
      "src/app/(geschuetzt)/protokoll/page.tsx",
      "src/app/(geschuetzt)/beteiligte/page.tsx",
      "src/app/(geschuetzt)/beteiligte/[id]/page.tsx",
      "src/app/(geschuetzt)/beteiligte/actions.ts",
    ]) {
      expect(found, `${expected} fehlt oder wird nicht erkannt`).toContain(expected);
    }
  });

  it("REQ-005: [10, 11] abmelden ist erlaubt trotz ausstehendem Passwortwechsel und ruft requireRole", () => {
    const source = readFileSync(path.resolve("src/app/_auth/abmelden.ts"), "utf8");
    expect(source).toMatch(/["']use server["']/);
    expect(source).toMatch(
      /requireRole\s*\(\s*ROLLEN_ALLE\s*,\s*\{\s*allowPendingPasswordChange:\s*true/,
    );
  });

  it("REQ-002: [1] die Anmeldeseite liegt unter der Ausnahme und die Ausnahme ist nur diese", () => {
    const anmeldung = walk(APP_DIR).filter((f) => rel(f).startsWith("src/app/anmeldung/"));
    expect(anmeldung.map(rel)).toContain("src/app/anmeldung/page.tsx");
    // Keine weitere Seite außerhalb von src/app/anmeldung darf ungeschützt sein (siehe oben).
    const outside = relevantFiles().filter((f) => !rel(f).startsWith("src/app/anmeldung/"));
    expect(outside.every(isGuarded)).toBe(true);
  });

  it("REQ-012: [16] die Seite /protokoll ruft requireRole(ROLLEN_ADMIN) vor jedem Datenzugriff auf", () => {
    const source = readFileSync(path.resolve("src/app/(geschuetzt)/protokoll/page.tsx"), "utf8");
    const guard = source.search(/\brequireRole\s*\(\s*ROLLEN_ADMIN\s*\)/);
    expect(guard, "requireRole(ROLLEN_ADMIN) fehlt").toBeGreaterThanOrEqual(0);
    for (const access of ["listAuditEntries(", "listUsers("]) {
      const first = source.indexOf(access, source.indexOf("export default"));
      if (first !== -1) expect(guard, `${access} steht vor der Prüfung`).toBeLessThan(first);
    }
  });
});
