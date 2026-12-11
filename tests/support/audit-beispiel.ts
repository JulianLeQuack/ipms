import type pg from "pg";
import { beforeAll, beforeEach } from "vitest";
import type { HistorienTyp } from "../../src/lib/audit/read";
import { AuditWriteError, actorFromUser, recordChange } from "../../src/lib/audit/record";
import { withTransaction } from "../../src/lib/db/pool";
import { ROLLEN_ADMIN, ROLLEN_ALLE, type SessionUser } from "../../src/lib/auth/roles";
import type { TestDb } from "./db";

/**
 * Beispielobjekt für REQ-010 und REQ-104 (design.md "Testaufbau"): existiert nur in Tests,
 * als echte Tabellen in der Testdatenbank der jeweiligen Datei. Die Funktionen folgen den
 * Regeln aus ADR 0005: eine Transaktion, `SELECT … FOR UPDATE`, `recordChange`,
 * `AuditWriteError` außerhalb der Transaktion in eine Meldung übersetzen.
 */

/** Meldung aus design.md "Meldungstexte" (`nichtProtokolliert`), bewusst als Literal. */
export const MELDUNG_NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";
export const MELDUNG_UNGUELTIG = "Ungültige Eingabe.";
export const MELDUNG_NICHT_GEFUNDEN = "Nicht gefunden.";

export type Beispiel = { id: number; name: string; menge: number | null; notiz: string | null };
export type BeispielWerte = { name: string; menge: number | null; notiz: string | null };
export type BeispielErgebnis =
  { ok: true; id: number; geaendert: boolean } | { ok: false; fehler: string };

type Actor = Pick<SessionUser, "id" | "email">;

function record(w: BeispielWerte): Record<string, string | null> {
  return {
    Name: w.name,
    Menge: w.menge === null ? null : String(w.menge),
    Notiz: w.notiz,
  };
}

function isCheckViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "23514";
}

async function guarded(fn: () => Promise<BeispielErgebnis>): Promise<BeispielErgebnis> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AuditWriteError) return { ok: false, fehler: MELDUNG_NICHT_PROTOKOLLIERT };
    if (isCheckViolation(error)) return { ok: false, fehler: MELDUNG_UNGUELTIG };
    throw error;
  }
}

export type BeispielApi = {
  anlegen(
    actor: Actor,
    werte: Partial<BeispielWerte> & { name: string },
    now: Date,
  ): Promise<BeispielErgebnis>;
  aendern(
    actor: Actor,
    id: number,
    werte: Partial<BeispielWerte>,
    now: Date,
  ): Promise<BeispielErgebnis>;
  loeschen(actor: Actor, id: number, now: Date): Promise<BeispielErgebnis>;
  kindAnlegen(actor: Actor, beispielId: number, text: string, now: Date): Promise<BeispielErgebnis>;
  kindAendern(actor: Actor, kindId: number, text: string, now: Date): Promise<BeispielErgebnis>;
  kindLoeschen(actor: Actor, kindId: number, now: Date): Promise<BeispielErgebnis>;
  /** Leert audit_log, users, sessions und die Beispieltabellen (für Eigenschaftstests je Lauf). */
  reset(): Promise<void>;
  get(id: number): Promise<Beispiel | undefined>;
  count(): Promise<number>;
  /** Existenzprüfung wie in einem Fachdaten-Feature; Rollen: alle. */
  historienTyp: HistorienTyp;
  /** Zweiter Typ nur für Admins (REQ-104, 6). */
  historienTypAdmin: HistorienTyp;
};

async function existiert(client: pg.ClientBase, id: number): Promise<boolean> {
  const { rowCount } = await client.query("SELECT 1 FROM beispiel WHERE id = $1", [id]);
  return (rowCount ?? 0) > 0;
}

/**
 * Registriert `beforeAll` (Tabellen anlegen) und `beforeEach` (leeren, `RESTART IDENTITY`).
 * Muss nach `setupTestDb()` aufgerufen werden, damit das Leeren nach dem Reset von
 * `audit_log` läuft.
 */
export function setupBeispiel(db: TestDb): BeispielApi {
  beforeAll(async () => {
    await db.pool.query(`
      CREATE TABLE IF NOT EXISTS beispiel (
        id    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name  text    NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
        menge integer,
        notiz text
      );
      CREATE TABLE IF NOT EXISTS beispiel_kind (
        id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        beispiel_id integer NOT NULL,
        text        text    NOT NULL
      );
    `);
  });
  beforeEach(async () => {
    await db.pool.query("TRUNCATE beispiel, beispiel_kind RESTART IDENTITY");
  });

  async function loadForUpdate(client: pg.ClientBase, id: number): Promise<Beispiel | undefined> {
    const { rows } = await client.query<Beispiel>(
      "SELECT id, name, menge, notiz FROM beispiel WHERE id = $1 FOR UPDATE",
      [id],
    );
    return rows[0];
  }

  return {
    anlegen: (actor, werte, now) =>
      guarded(() =>
        withTransaction(async (client): Promise<BeispielErgebnis> => {
          const w: BeispielWerte = { menge: null, notiz: null, ...werte };
          const { rows } = await client.query<{ id: number }>(
            "INSERT INTO beispiel (name, menge, notiz) VALUES ($1, $2, $3) RETURNING id",
            [w.name, w.menge, w.notiz],
          );
          const id = (rows[0] as { id: number }).id;
          await recordChange(
            client,
            {
              actor: actorFromUser(actor),
              object: { type: "beispiel", id },
              objectLabel: w.name,
              before: null,
              after: record(w),
            },
            now,
          );
          return { ok: true, id, geaendert: true };
        }, "beispiel/anlegen"),
      ),

    aendern: (actor, id, werte, now) =>
      guarded(() =>
        withTransaction(async (client): Promise<BeispielErgebnis> => {
          const before = await loadForUpdate(client, id);
          if (!before) return { ok: false, fehler: MELDUNG_NICHT_GEFUNDEN };
          const after: BeispielWerte = {
            name: werte.name ?? before.name,
            menge: werte.menge === undefined ? before.menge : werte.menge,
            notiz: werte.notiz === undefined ? before.notiz : werte.notiz,
          };
          await client.query(
            "UPDATE beispiel SET name = $2, menge = $3, notiz = $4 WHERE id = $1",
            [id, after.name, after.menge, after.notiz],
          );
          const geaendert = await recordChange(
            client,
            {
              actor: actorFromUser(actor),
              object: { type: "beispiel", id },
              objectLabel: after.name,
              before: record(before),
              after: record(after),
            },
            now,
          );
          return { ok: true, id, geaendert };
        }, "beispiel/aendern"),
      ),

    loeschen: (actor, id, now) =>
      guarded(() =>
        withTransaction(async (client): Promise<BeispielErgebnis> => {
          const before = await loadForUpdate(client, id);
          if (!before) return { ok: false, fehler: MELDUNG_NICHT_GEFUNDEN };
          await client.query("DELETE FROM beispiel_kind WHERE beispiel_id = $1", [id]);
          await client.query("DELETE FROM beispiel WHERE id = $1", [id]);
          await recordChange(
            client,
            {
              actor: actorFromUser(actor),
              object: { type: "beispiel", id },
              objectLabel: before.name,
              before: record(before),
              after: null,
            },
            now,
          );
          return { ok: true, id, geaendert: true };
        }, "beispiel/loeschen"),
      ),

    kindAnlegen: (actor, beispielId, text, now) =>
      guarded(() =>
        withTransaction(async (client): Promise<BeispielErgebnis> => {
          const parent = await loadForUpdate(client, beispielId);
          if (!parent) return { ok: false, fehler: MELDUNG_NICHT_GEFUNDEN };
          const { rows } = await client.query<{ id: number }>(
            "INSERT INTO beispiel_kind (beispiel_id, text) VALUES ($1, $2) RETURNING id",
            [beispielId, text],
          );
          const id = (rows[0] as { id: number }).id;
          await recordChange(
            client,
            {
              actor: actorFromUser(actor),
              object: { type: "beispiel_kind", id },
              objectLabel: text,
              parent: { type: "beispiel", id: beispielId },
              before: null,
              after: { Text: text },
            },
            now,
          );
          return { ok: true, id, geaendert: true };
        }, "beispiel/kindAnlegen"),
      ),

    kindAendern: (actor, kindId, text, now) =>
      guarded(() =>
        withTransaction(async (client): Promise<BeispielErgebnis> => {
          const { rows } = await client.query<{ beispiel_id: number; text: string }>(
            "SELECT beispiel_id, text FROM beispiel_kind WHERE id = $1 FOR UPDATE",
            [kindId],
          );
          const before = rows[0];
          if (!before) return { ok: false, fehler: MELDUNG_NICHT_GEFUNDEN };
          await client.query("UPDATE beispiel_kind SET text = $2 WHERE id = $1", [kindId, text]);
          const geaendert = await recordChange(
            client,
            {
              actor: actorFromUser(actor),
              object: { type: "beispiel_kind", id: kindId },
              objectLabel: text,
              parent: { type: "beispiel", id: before.beispiel_id },
              before: { Text: before.text },
              after: { Text: text },
            },
            now,
          );
          return { ok: true, id: kindId, geaendert };
        }, "beispiel/kindAendern"),
      ),

    kindLoeschen: (actor, kindId, now) =>
      guarded(() =>
        withTransaction(async (client): Promise<BeispielErgebnis> => {
          const { rows } = await client.query<{ beispiel_id: number; text: string }>(
            "SELECT beispiel_id, text FROM beispiel_kind WHERE id = $1 FOR UPDATE",
            [kindId],
          );
          const before = rows[0];
          if (!before) return { ok: false, fehler: MELDUNG_NICHT_GEFUNDEN };
          await client.query("DELETE FROM beispiel_kind WHERE id = $1", [kindId]);
          await recordChange(
            client,
            {
              actor: actorFromUser(actor),
              object: { type: "beispiel_kind", id: kindId },
              objectLabel: before.text,
              parent: { type: "beispiel", id: before.beispiel_id },
              before: { Text: before.text },
              after: null,
            },
            now,
          );
          return { ok: true, id: kindId, geaendert: true };
        }, "beispiel/kindLoeschen"),
      ),

    async reset() {
      await db.reset();
      await db.pool.query("TRUNCATE beispiel, beispiel_kind RESTART IDENTITY");
    },
    async get(id) {
      const { rows } = await db.pool.query<Beispiel>(
        "SELECT id, name, menge, notiz FROM beispiel WHERE id = $1",
        [id],
      );
      return rows[0];
    },
    async count() {
      const { rows } = await db.pool.query<{ n: number }>(
        "SELECT count(*)::int AS n FROM beispiel",
      );
      return rows[0]?.n ?? 0;
    },
    historienTyp: { objektTyp: "beispiel", rollen: ROLLEN_ALLE, existiert },
    historienTypAdmin: { objektTyp: "beispiel", rollen: ROLLEN_ADMIN, existiert },
  };
}
