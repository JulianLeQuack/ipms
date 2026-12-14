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
import { ROLLE_TITEL, isPartyRole, type PartyRole } from "./validation";

export type CaseParty = {
  id: number;
  partyId: number;
  partyName: string;
  role: PartyRole;
};
export type PartyCase = { caseId: number; internalNumber: string; title: string; role: PartyRole };
export type LinkResult = { ok: true } | { ok: false; fehler: string };

const MAX_ID = 2_147_483_647;
const parseId = (id: unknown): number | null =>
  typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;

function requireWriter(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_BEARBEITEN).ok) throw new ForbiddenError();
}
function requireReader(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_ALLE).ok) throw new ForbiddenError();
}

function auditFehler(error: unknown): LinkResult {
  if (error instanceof AuditWriteError) {
    return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
  }
  throw error;
}

/** Beteiligten mit Rolle zur Akte hinzufügen (REQ-032, 1, 2, 5, 7). */
export async function addCaseParty(
  actor: SessionUser,
  caseId: unknown,
  partyId: unknown,
  role: unknown,
  now: Date = new Date(),
): Promise<LinkResult> {
  requireWriter(actor);
  const cid = parseId(caseId);
  if (cid === null) return { ok: false, fehler: M.nichtGefunden };
  const pid = parseId(partyId);
  if (pid === null) return { ok: false, fehler: M.beteiligterNichtGefunden };
  if (!isPartyRole(role)) return { ok: false, fehler: M.rolleUngueltig };
  return withTransaction(async (client): Promise<LinkResult> => {
    // Sperre auf die Akte: serialisiert mit Statuswechsel und Entfernen.
    const c = await client.query<{ internal_number: string; title: string }>(
      "SELECT internal_number, title FROM cases WHERE id = $1 FOR UPDATE",
      [cid],
    );
    if (!c.rows[0]) return { ok: false, fehler: M.nichtGefunden };
    const p = await client.query<{ name: string }>(
      "SELECT name FROM parties WHERE id = $1 FOR SHARE",
      [pid],
    );
    if (!p.rows[0]) return { ok: false, fehler: M.beteiligterNichtGefunden };
    const ins = await client.query(
      `INSERT INTO case_parties (case_id, party_id, role) VALUES ($1, $2, $3)
       ON CONFLICT (case_id, party_id, role) DO NOTHING`,
      [cid, pid, role],
    );
    if (ins.rowCount === 0) return { ok: false, fehler: M.verknuepfungVorhanden };
    await recordAudit(
      client,
      {
        actor: actorFromUser(actor),
        action: "updated",
        objectType: "case",
        objectId: cid,
        objectLabel: `${c.rows[0].internal_number} ${c.rows[0].title}`,
        changes: [{ feld: `Beteiligter (${ROLLE_TITEL[role]})`, neu: p.rows[0].name }],
      },
      now,
    );
    return { ok: true };
  }, "addCaseParty").catch(auditFehler);
}

/** Verknüpfung entfernen (REQ-032, 4, 7). */
export async function removeCaseParty(
  actor: SessionUser,
  linkId: unknown,
  now: Date = new Date(),
): Promise<LinkResult> {
  requireWriter(actor);
  const id = parseId(linkId);
  if (id === null) return { ok: false, fehler: M.verknuepfungNichtGefunden };
  return withTransaction(async (client): Promise<LinkResult> => {
    const { rows } = await client.query<{
      case_id: number;
      role: PartyRole;
      name: string;
      internal_number: string;
      title: string;
    }>(
      `DELETE FROM case_parties cp USING cases c, parties p
       WHERE cp.id = $1 AND c.id = cp.case_id AND p.id = cp.party_id
       RETURNING cp.case_id, cp.role, p.name, c.internal_number, c.title`,
      [id],
    );
    const r = rows[0];
    if (!r) return { ok: false, fehler: M.verknuepfungNichtGefunden };
    await recordAudit(
      client,
      {
        actor: actorFromUser(actor),
        action: "updated",
        objectType: "case",
        objectId: r.case_id,
        objectLabel: `${r.internal_number} ${r.title}`,
        changes: [{ feld: `Beteiligter (${ROLLE_TITEL[r.role]})`, alt: r.name }],
      },
      now,
    );
    return { ok: true };
  }, "removeCaseParty").catch(auditFehler);
}

export async function listCaseParties(actor: SessionUser, caseId: unknown): Promise<CaseParty[]> {
  requireReader(actor);
  const id = parseId(caseId);
  if (id === null) return [];
  return withTransaction(async (client) => {
    const { rows } = await client.query<CaseParty>(
      `SELECT cp.id, cp.party_id AS "partyId", p.name AS "partyName", cp.role
       FROM case_parties cp JOIN parties p ON p.id = cp.party_id
       WHERE cp.case_id = $1
       ORDER BY array_position(ARRAY['applicant','inventor','agent','client'], cp.role), lower(p.name), cp.id`,
      [id],
    );
    return rows;
  }, "listCaseParties");
}

/** Alle Akten eines Beteiligten (REQ-023, 2). */
export async function listCasesOfParty(actor: SessionUser, partyId: unknown): Promise<PartyCase[]> {
  requireReader(actor);
  const id = parseId(partyId);
  if (id === null) return [];
  return withTransaction(async (client) => {
    const { rows } = await client.query<PartyCase>(
      `SELECT c.id AS "caseId", c.internal_number AS "internalNumber", c.title, cp.role
       FROM case_parties cp JOIN cases c ON c.id = cp.case_id
       WHERE cp.party_id = $1
       ORDER BY c.internal_number DESC, cp.id`,
      [id],
    );
    return rows;
  }, "listCasesOfParty");
}
