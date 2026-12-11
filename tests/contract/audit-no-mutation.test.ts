import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as filter from "../../src/lib/audit/filter";
import * as messages from "../../src/lib/audit/messages";
import * as read from "../../src/lib/audit/read";
import * as record from "../../src/lib/audit/record";

// REQ-011, 1: Die Anwendung enthält keine Funktion, die Protokolleinträge ändert oder löscht.
const SRC = path.resolve("src");
const AUDIT_DIR = path.resolve("src/lib/audit");
const PROTOKOLL_DIR = path.resolve("src/app/(geschuetzt)/protokoll");

function walk(dir: string): string[] {
  const result: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full));
    else result.push(full);
  }
  return result;
}

const rel = (file: string) => path.relative(path.resolve("."), file).split(path.sep).join("/");

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** Ändernde SQL-Anweisung, die audit_log (nicht audit_log_*) nennt. */
const MUTATION = /\b(UPDATE|DELETE|TRUNCATE|ALTER|DROP)\b[^;`"']{0,200}?\baudit_log\b(?!_)/i;
const MUTATION_TRIGGER = /\b(DROP|ALTER|DISABLE)\b[^;`"']{0,200}?\baudit_log_immutable\b/i;

describe("Keine ändernden Zugriffe auf audit_log in src/**", () => {
  it("REQ-011: [1] die Suchregel erkennt ändernde Anweisungen (Selbsttest)", () => {
    for (const sql of [
      "UPDATE audit_log SET changes = '[]'",
      "delete from audit_log where id = 1",
      "TRUNCATE audit_log",
      "TRUNCATE users, audit_log CASCADE",
      "ALTER TABLE audit_log DISABLE TRIGGER ALL",
      "DROP TABLE audit_log",
      "DELETE\n  FROM audit_log",
    ]) {
      expect(MUTATION.test(sql), sql).toBe(true);
    }
    for (const sql of [
      "INSERT INTO audit_log (occurred_at) VALUES ($1)",
      "SELECT * FROM audit_log WHERE id = 1",
      "UPDATE users SET role = $2 WHERE id = $1",
    ]) {
      expect(MUTATION.test(sql), sql).toBe(false);
    }
    expect(MUTATION_TRIGGER.test("DROP TRIGGER audit_log_immutable ON audit_log")).toBe(true);
  });

  it("REQ-011: [1] die Anwendung greift auf audit_log zu (die Suche ist nicht leer) und ändert nichts", () => {
    const sources = walk(SRC).filter((f) => /\.(ts|tsx|mjs|js|sql)$/.test(f));
    const mentioning = sources.filter((f) => /\baudit_log\b/.test(readFileSync(f, "utf8")));
    expect(mentioning.map(rel), "kein Quelltext nennt audit_log").not.toEqual([]);
    const offending = sources
      .filter((f) => {
        const code = stripComments(readFileSync(f, "utf8"));
        return MUTATION.test(code) || MUTATION_TRIGGER.test(code);
      })
      .map(rel);
    expect(offending, "ändernder Zugriff auf audit_log").toEqual([]);
  });

  it("REQ-011: [1] src/lib/audit enthält genau die vorgesehenen Dateien", () => {
    expect(existsSync(AUDIT_DIR), "src/lib/audit fehlt").toBe(true);
    expect(readdirSync(AUDIT_DIR).sort()).toEqual([
      "filter.ts",
      "messages.ts",
      "read.ts",
      "record.ts",
    ]);
  });

  it("REQ-011: [1] src/lib/audit exportiert nur Schreib-, Lese- und Filterfunktionen, Konstanten und Fehlerklassen", () => {
    const allowed: Record<string, string[]> = {
      record: [
        "AKTION_TITEL",
        "AuditWriteError",
        "OBJEKTTYP_TITEL",
        "SYSTEMTYPEN",
        "SYSTEM_ACTOR",
        "actorFromUser",
        "diffFields",
        "loginAttemptLabel",
        "recordAudit",
        "recordChange",
      ],
      filter: ["parseCursor", "parseGermanDate", "parseProtokollFilter"],
      read: ["listAuditEntries", "readObjectHistory"],
      messages: ["MELDUNG_AUDIT"],
    };
    const modules: Record<string, Record<string, unknown>> = { record, filter, read, messages };
    for (const [name, expected] of Object.entries(allowed)) {
      expect(Object.keys(modules[name] ?? {}).sort(), `Exporte von ${name}.ts`).toEqual(
        [...expected].sort(),
      );
    }
  });

  it("REQ-011: [1] unter src/app/(geschuetzt)/protokoll gibt es keine Server Action und keine route.ts", () => {
    expect(existsSync(PROTOKOLL_DIR), "Seite /protokoll fehlt").toBe(true);
    const files = walk(PROTOKOLL_DIR);
    expect(files.map(rel)).toContain("src/app/(geschuetzt)/protokoll/page.tsx");
    expect(files.filter((f) => path.basename(f).startsWith("route.")).map(rel)).toEqual([]);
    const withUseServer = files.filter((f) => /["']use server["']/.test(readFileSync(f, "utf8")));
    expect(withUseServer.map(rel)).toEqual([]);
  });

  it("REQ-011: [1] die gemeinsame Tabelle und die Seite lesen nur (kein Formular mit POST, kein dangerouslySetInnerHTML)", () => {
    for (const file of [
      path.join(PROTOKOLL_DIR, "page.tsx"),
      path.resolve("src/app/_audit/eintraege-tabelle.tsx"),
    ]) {
      expect(existsSync(file), `${rel(file)} fehlt`).toBe(true);
      const source = readFileSync(file, "utf8");
      expect(source).not.toMatch(/dangerouslySetInnerHTML/);
      expect(source).not.toMatch(/method\s*=\s*["']post["']/i);
    }
  });
});
