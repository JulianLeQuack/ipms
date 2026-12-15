import { MELDUNG_AUDIT } from "../audit/messages";
import { AuditWriteError, actorFromUser, recordChange, type AuditRecord } from "../audit/record";
import {
  ForbiddenError,
  ROLLEN_ALLE,
  ROLLEN_BEARBEITEN,
  authorize,
  type SessionUser,
} from "../auth/roles";
import { withTransaction } from "../db/pool";
import {
  SEITENGROESSE,
  paginiere,
  parseSeite,
  parseSortierung,
  seitenInfo,
  type Seite,
  type Sortierung,
} from "../listen";
import { countryName } from "./countries";
import { MELDUNG_BETEILIGTE as M } from "./messages";
import {
  ART_TITEL,
  escapeLike,
  parsePartyInput,
  type PartyFieldErrors,
  type PartyInput,
} from "./validation";

export type Party = PartyInput & { id: number };
export type PartyResult =
  { ok: true; id: number } | { ok: false; fehler: string; felder?: PartyFieldErrors };

const MAX_ID = 2_147_483_647; // integer-Spalte
const COLUMNS = "id, name, kind, address, country, email";

/** Zweite serverseitige Linie (Art. 11): nur Admin und Bearbeiter dürfen schreiben. */
function requireWriter(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_BEARBEITEN).ok) throw new ForbiddenError();
}

function requireReader(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_ALLE).ok) throw new ForbiddenError();
}

function parseId(id: unknown): number | null {
  return typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;
}

/** Werte als Anzeigetext, wie das Protokoll sie dauerhaft zeigt (Audit-Design). */
function auditRecord(p: PartyInput): AuditRecord {
  return {
    Name: p.name,
    Art: ART_TITEL[p.kind],
    Anschrift: p.address,
    Land: `${countryName(p.country)} (${p.country})`,
    "E-Mail": p.email,
  };
}

/** Übersetzt einen nicht speicherbaren Protokolleintrag (Rollback ist bereits erfolgt). */
function auditFehler(error: unknown): PartyResult {
  if (error instanceof AuditWriteError) {
    return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
  }
  throw error;
}

export async function createParty(
  actor: SessionUser,
  input: Record<string, unknown>,
  now: Date = new Date(),
): Promise<PartyResult> {
  requireWriter(actor);
  const parsed = parsePartyInput(input);
  if (!parsed.ok) return parsed;
  const p = parsed.value;
  return withTransaction(async (client): Promise<PartyResult> => {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO parties (name, kind, address, country, email)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [p.name, p.kind, p.address, p.country, p.email],
    );
    const id = (rows[0] as { id: number }).id;
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "party", id },
        objectLabel: p.name,
        before: null,
        after: auditRecord(p),
      },
      now,
    );
    return { ok: true, id };
  }, "createParty").catch(auditFehler);
}

export async function updateParty(
  actor: SessionUser,
  partyId: unknown,
  input: Record<string, unknown>,
  now: Date = new Date(),
): Promise<PartyResult> {
  requireWriter(actor);
  const id = parseId(partyId);
  if (id === null) return { ok: false, fehler: M.nichtGefunden };
  const parsed = parsePartyInput(input);
  if (!parsed.ok) return parsed;
  const p = parsed.value;
  return withTransaction(async (client): Promise<PartyResult> => {
    const { rows } = await client.query<Party>(
      `SELECT ${COLUMNS} FROM parties WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const before = rows[0];
    if (!before) return { ok: false, fehler: M.nichtGefunden };
    await client.query(
      `UPDATE parties SET name = $2, kind = $3, address = $4, country = $5, email = $6
       WHERE id = $1`,
      [id, p.name, p.kind, p.address, p.country, p.email],
    );
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "party", id },
        objectLabel: p.name,
        before: auditRecord(before),
        after: auditRecord(p),
      },
      now,
    );
    return { ok: true, id };
  }, "updateParty").catch(auditFehler);
}

export async function deleteParty(
  actor: SessionUser,
  partyId: unknown,
  now: Date = new Date(),
): Promise<PartyResult> {
  requireWriter(actor);
  const id = parseId(partyId);
  if (id === null) return { ok: false, fehler: M.nichtGefunden };
  return withTransaction(async (client): Promise<PartyResult> => {
    // Löschschutz (REQ-023, 1): verknüpfte Akten nennen; FK RESTRICT sichert den Gleichzeitigkeitsfall.
    const links = await client.query<{ internal_number: string }>(
      `SELECT DISTINCT c.internal_number FROM case_parties cp JOIN cases c ON c.id = cp.case_id
       WHERE cp.party_id = $1 ORDER BY c.internal_number`,
      [id],
    );
    if (links.rows.length > 0) {
      const nummern = links.rows.map((r) => r.internal_number).join(", ");
      return { ok: false, fehler: `${M.verknuepft} Akten: ${nummern}` };
    }
    const { rows } = await client.query<Party>(
      `DELETE FROM parties WHERE id = $1 RETURNING ${COLUMNS}`,
      [id],
    );
    const old = rows[0];
    if (!old) return { ok: false, fehler: M.nichtGefunden };
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "party", id },
        objectLabel: old.name,
        before: auditRecord(old),
        after: null,
      },
      now,
    );
    return { ok: true, id };
  }, "deleteParty").catch((error: unknown) => {
    if ((error as { code?: unknown } | null)?.code === "23503") {
      return { ok: false as const, fehler: M.verknuepft };
    }
    return auditFehler(error);
  });
}

/** Suche nach Namensteil, Groß-/Kleinschreibung egal; leerer Begriff liefert alle (REQ-021). */
export async function searchParties(actor: SessionUser, term: unknown): Promise<Party[]> {
  requireReader(actor);
  const text = typeof term === "string" ? term.trim() : "";
  return withTransaction(async (client) => {
    const { rows } = await client.query<Party>(
      `SELECT ${COLUMNS} FROM parties WHERE name ILIKE $1 ORDER BY lower(name), id`,
      [`%${escapeLike(text)}%`],
    );
    return rows;
  }, "searchParties");
}

const PARTY_SORT_SQL: Record<string, string> = {
  name: "lower(name)",
  art: "kind",
  land: "country",
  email: "email",
};
export const BETEILIGTE_SORTIERUNG = Object.keys(PARTY_SORT_SQL);
export const BETEILIGTE_STANDARD: Sortierung = { schluessel: "name", richtung: "asc" };

/** Seitenweise Beteiligte (REQ-134): 50 je Seite, sortierbar, mit Gesamtzahl. */
export async function searchPartiesPage(
  actor: SessionUser,
  term: unknown,
  anfrage: { seite?: unknown; sortierung?: unknown; richtung?: unknown } = {},
): Promise<Seite<Party>> {
  requireReader(actor);
  const text = typeof term === "string" ? term.trim() : "";
  const like = `%${escapeLike(text)}%`;
  const sortierung = parseSortierung(anfrage, BETEILIGTE_SORTIERUNG, BETEILIGTE_STANDARD);
  const spalte = PARTY_SORT_SQL[sortierung.schluessel] as string;
  const richtung = sortierung.richtung === "desc" ? "DESC" : "ASC";
  return withTransaction(async (client) => {
    const { rows: z } = await client.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM parties WHERE name ILIKE $1",
      [like],
    );
    const gesamt = (z[0] as { n: number }).n;
    const info = seitenInfo(gesamt, parseSeite(anfrage.seite));
    const { rows } = await client.query<Party>(
      `SELECT ${COLUMNS} FROM parties WHERE name ILIKE $1
       ORDER BY ${spalte} ${richtung} NULLS LAST, id
       LIMIT ${SEITENGROESSE} OFFSET ${info.offset}`,
      [like],
    );
    return paginiere(rows, gesamt, info.seite, info.seitenzahl, sortierung);
  }, "searchPartiesPage");
}

export async function getParty(actor: SessionUser, partyId: unknown): Promise<Party | null> {
  requireReader(actor);
  const id = parseId(partyId);
  if (id === null) return null;
  return withTransaction(async (client) => {
    const { rows } = await client.query<Party>(`SELECT ${COLUMNS} FROM parties WHERE id = $1`, [
      id,
    ]);
    return rows[0] ?? null;
  }, "getParty");
}
