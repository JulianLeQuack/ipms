import type { PoolClient } from "pg";
import { MELDUNG_AUDIT } from "../audit/messages";
import { AuditWriteError, actorFromUser, recordAudit } from "../audit/record";
import {
  ForbiddenError,
  ROLLEN_ALLE,
  ROLLEN_BEARBEITEN,
  authorize,
  type SessionUser,
} from "../auth/roles";
import { withTransaction } from "../db/pool";
import { MELDUNG_AKTEN as M } from "./messages";

export type FamilyMember = { id: number; internalNumber: string; title: string };
export type FamilyResult = { ok: true } | { ok: false; fehler: string };

const MAX_ID = 2_147_483_647;
const parseId = (id: unknown): number | null =>
  typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;

function requireWriter(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_BEARBEITEN).ok) throw new ForbiddenError();
}

type Row = { id: number; internal_number: string; title: string; family_id: number | null };

async function audit(
  client: PoolClient,
  actor: SessionUser,
  c: Row,
  change: { alt?: string | null; neu?: string | null },
  now: Date,
): Promise<void> {
  await recordAudit(
    client,
    {
      actor: actorFromUser(actor),
      action: "updated",
      objectType: "case",
      objectId: c.id,
      objectLabel: `${c.internal_number} ${c.title}`,
      changes: [{ feld: "Familie", ...change }],
    },
    now,
  );
}

const label = (familyId: number) => `Familie ${familyId}`;

function auditFehler(error: unknown): FamilyResult {
  if (error instanceof AuditWriteError) {
    return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
  }
  throw error;
}

/** Ordnet die Akte mit `internalNumber` der Familie der Akte `caseId` zu (REQ-033, 1 bis 3, 6). */
export async function addToFamily(
  actor: SessionUser,
  caseId: unknown,
  internalNumber: unknown,
  now: Date = new Date(),
): Promise<FamilyResult> {
  requireWriter(actor);
  const anchorId = parseId(caseId);
  if (anchorId === null) return { ok: false, fehler: M.nichtGefunden };
  const number = typeof internalNumber === "string" ? internalNumber.trim() : "";
  return withTransaction(async (client): Promise<FamilyResult> => {
    const joiner = await client.query<{ id: number }>(
      "SELECT id FROM cases WHERE internal_number = $1",
      [number],
    );
    const joinerId = joiner.rows[0]?.id;
    if (joinerId === undefined) return { ok: false, fehler: M.nummerUnbekannt };
    if (joinerId === anchorId) return { ok: false, fehler: M.selbstZuordnen };
    // Beide Akten in fester Reihenfolge sperren (keine Verklemmung bei Gegenläufigkeit).
    const { rows } = await client.query<Row>(
      `SELECT id, internal_number, title, family_id FROM cases
       WHERE id IN ($1, $2) ORDER BY id FOR UPDATE`,
      [anchorId, joinerId],
    );
    const anchor = rows.find((r) => r.id === anchorId);
    const other = rows.find((r) => r.id === joinerId);
    if (!anchor) return { ok: false, fehler: M.nichtGefunden };
    if (!other) return { ok: false, fehler: M.nummerUnbekannt };
    if (other.family_id !== null) {
      return {
        ok: false,
        fehler: other.family_id === anchor.family_id ? M.schonInFamilie : M.andereFamilie,
      };
    }
    let familyId = anchor.family_id;
    if (familyId === null) {
      const f = await client.query<{ id: number }>(
        "INSERT INTO families DEFAULT VALUES RETURNING id",
      );
      familyId = (f.rows[0] as { id: number }).id;
      await client.query("UPDATE cases SET family_id = $2 WHERE id = $1", [anchorId, familyId]);
      await audit(client, actor, anchor, { neu: label(familyId) }, now);
    }
    await client.query("UPDATE cases SET family_id = $2 WHERE id = $1", [joinerId, familyId]);
    await audit(client, actor, other, { neu: label(familyId) }, now);
    return { ok: true };
  }, "addToFamily").catch(auditFehler);
}

/** Entfernt die Akte aus ihrer Familie; die Familie löst sich bei weniger als zwei Akten auf (REQ-033, 4, 6). */
export async function removeFromFamily(
  actor: SessionUser,
  caseId: unknown,
  now: Date = new Date(),
): Promise<FamilyResult> {
  requireWriter(actor);
  const id = parseId(caseId);
  if (id === null) return { ok: false, fehler: M.nichtGefunden };
  return withTransaction(async (client): Promise<FamilyResult> => {
    const c = await client.query<Row>(
      "SELECT id, internal_number, title, family_id FROM cases WHERE id = $1 FOR UPDATE",
      [id],
    );
    const self = c.rows[0];
    if (!self) return { ok: false, fehler: M.nichtGefunden };
    const familyId = self.family_id;
    if (familyId === null) return { ok: false, fehler: M.keineFamilie };
    // Alle Akten der Familie sperren, damit gleichzeitiges Entfernen richtig zählt.
    const members = await client.query<Row>(
      `SELECT id, internal_number, title, family_id FROM cases
       WHERE family_id = $1 ORDER BY id FOR UPDATE`,
      [familyId],
    );
    await client.query("UPDATE cases SET family_id = NULL WHERE id = $1", [id]);
    await audit(client, actor, self, { alt: label(familyId) }, now);
    const rest = members.rows.filter((m) => m.id !== id);
    if (rest.length < 2) {
      for (const m of rest) {
        await client.query("UPDATE cases SET family_id = NULL WHERE id = $1", [m.id]);
        await audit(client, actor, m, { alt: label(familyId) }, now);
      }
      await client.query("DELETE FROM families WHERE id = $1", [familyId]);
    }
    return { ok: true };
  }, "removeFromFamily").catch(auditFehler);
}

/** Alle Akten der Familie der Akte (einschließlich ihr selbst); leer ohne Familie. */
export async function listFamily(actor: SessionUser, caseId: unknown): Promise<FamilyMember[]> {
  if (!authorize(actor, ROLLEN_ALLE).ok) throw new ForbiddenError();
  const id = parseId(caseId);
  if (id === null) return [];
  return withTransaction(async (client) => {
    const { rows } = await client.query<FamilyMember>(
      `SELECT m.id, m.internal_number AS "internalNumber", m.title
       FROM cases c JOIN cases m ON m.family_id = c.family_id
       WHERE c.id = $1 ORDER BY m.internal_number`,
      [id],
    );
    return rows;
  }, "listFamily");
}
