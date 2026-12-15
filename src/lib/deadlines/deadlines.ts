import { MELDUNG_AUDIT } from "../audit/messages";
import { AuditWriteError, actorFromUser, recordChange, type AuditRecord } from "../audit/record";
import {
  ForbiddenError,
  ROLLEN_ALLE,
  ROLLEN_BEARBEITEN,
  authorize,
  type SessionUser,
} from "../auth/roles";
import { berlinToday } from "../cases/cases";
import { isOfficeCode } from "../cases/offices";
import { escapeLike } from "../parties/validation";
import { formatDate } from "../cases/validation";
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
import { MELDUNG_FRISTEN as M } from "./messages";
import {
  ART_TITEL,
  isDeadlineKind,
  isPlausibleDueDate,
  parseDeadlineInput,
  type DeadlineInput,
  type DeadlineKind,
  type FieldErrors,
} from "./validation";

export type Deadline = {
  id: number;
  kind: DeadlineKind;
  dueDate: string;
  description: string;
  status: "open" | "done" | "cancelled";
  doneDate: string | null;
  doneBy: string | null;
  cancelledDate: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  feeYear: number | null;
  amount: string | null;
  currency: string | null;
  overdue: boolean;
};
export type DueDeadline = Deadline & {
  caseId: number;
  internalNumber: string;
  title: string;
  country: string;
};
export type DueFilter = { kind: DeadlineKind | null; country: string | null; text: string };
/** `rueckfrage`: das unplausible Datum, das der Benutzer bestätigen muss (REQ-040, 12, 13). */
export type CreateResult =
  | { ok: true; id: number }
  | { ok: false; felder: FieldErrors; allgemein?: string; rueckfrage?: string };
export type CompleteResult = { ok: true; id: number } | { ok: false; fehler: string };
export type CancelResult =
  | { ok: true; id: number }
  | { ok: false; fehler: string }
  | { ok: false; felder: { grund: string } };

const GRUND_MAX = 500;

const MAX_ID = 2_147_483_647;
const parseId = (id: unknown): number | null =>
  typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;

function requireWriter(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_BEARBEITEN).ok) throw new ForbiddenError();
}
function requireReader(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_ALLE).ok) throw new ForbiddenError();
}

function schreibFehler(error: unknown): { ok: false; felder: FieldErrors; allgemein: string } {
  if (error instanceof AuditWriteError) {
    return { ok: false, felder: {}, allgemein: MELDUNG_AUDIT.nichtProtokolliert };
  }
  throw error;
}

function auditRecord(d: DeadlineInput): AuditRecord {
  return {
    Art: ART_TITEL[d.kind],
    Fälligkeit: formatDate(d.dueDate),
    ...(d.description ? { Beschreibung: d.description } : {}),
    Status: "offen",
    ...(d.fee
      ? {
          Gebührenjahr: String(d.fee.year),
          Betrag: `${d.fee.amount} ${d.fee.currency}`,
        }
      : {}),
  };
}

/** Frist oder Jahresgebühr an einer Akte anlegen (REQ-040, 1 bis 4, 8; REQ-041). */
export async function createDeadline(
  actor: SessionUser,
  caseId: unknown,
  input: Record<string, unknown>,
  now: Date = new Date(),
): Promise<CreateResult> {
  requireWriter(actor);
  const parsed = parseDeadlineInput(input);
  if (!parsed.ok) return { ok: false, felder: parsed.felder };
  const d = parsed.value;
  const bestaetigt = typeof input.bestaetigt === "string" ? input.bestaetigt : "";
  if (!isPlausibleDueDate(d.dueDate, berlinToday(now)) && bestaetigt !== d.dueDate) {
    const meldung = d.dueDate < "1900-01-01" ? M.datumZuAlt : M.datumZuFern;
    return {
      ok: false,
      felder: { dueDate: meldung(formatDate(d.dueDate)) },
      rueckfrage: d.dueDate,
    };
  }
  const cid = parseId(caseId);
  if (cid === null) return { ok: false, felder: {}, allgemein: M.akteNichtGefunden };
  return withTransaction(async (client): Promise<CreateResult> => {
    // Sperre auf die Akte: serialisiert gleichzeitiges Anlegen derselben Gebührenjahre.
    const c = await client.query<{ internal_number: string }>(
      "SELECT internal_number FROM cases WHERE id = $1 FOR UPDATE",
      [cid],
    );
    if (!c.rows[0]) return { ok: false, felder: {}, allgemein: M.akteNichtGefunden };
    const ins = await client.query<{ id: number }>(
      `INSERT INTO deadlines (case_id, kind, due_date, description, fee_year, amount, currency)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (case_id, fee_year) WHERE kind = 'annual_fee' AND status <> 'cancelled'
       DO NOTHING
       RETURNING id`,
      [
        cid,
        d.kind,
        d.dueDate,
        d.description,
        d.fee?.year ?? null,
        d.fee?.amount ?? null,
        d.fee?.currency ?? null,
      ],
    );
    const row = ins.rows[0];
    if (!row) return { ok: false, felder: { feeYear: M.jahrVergeben } };
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "deadline", id: row.id },
        objectLabel: `${c.rows[0].internal_number} ${ART_TITEL[d.kind]} ${formatDate(d.dueDate)}`,
        parent: { type: "case", id: cid },
        before: null,
        after: auditRecord(d),
      },
      now,
    );
    return { ok: true, id: row.id };
  }, "createDeadline").catch(schreibFehler);
}

/** Frist als erledigt markieren; Datum ist der heutige Tag in Berlin (REQ-040, 5, 6, 8). */
export async function completeDeadline(
  actor: SessionUser,
  deadlineId: unknown,
  now: Date = new Date(),
): Promise<CompleteResult> {
  requireWriter(actor);
  const id = parseId(deadlineId);
  if (id === null) return { ok: false, fehler: M.fristNichtGefunden };
  const today = berlinToday(now);
  return withTransaction(async (client): Promise<CompleteResult> => {
    const { rows } = await client.query<{
      case_id: number;
      kind: DeadlineKind;
      due_date: string;
      status: string;
      internal_number: string;
    }>(
      `SELECT d.case_id, d.kind, to_char(d.due_date, 'YYYY-MM-DD') AS due_date, d.status,
              c.internal_number
       FROM deadlines d JOIN cases c ON c.id = d.case_id
       WHERE d.id = $1 FOR UPDATE OF d`,
      [id],
    );
    const r = rows[0];
    if (!r) return { ok: false, fehler: M.fristNichtGefunden };
    if (r.status === "done") return { ok: false, fehler: M.schonErledigt };
    if (r.status === "cancelled") return { ok: false, fehler: M.schonStorniert };
    await client.query(
      "UPDATE deadlines SET status = 'done', done_date = $2, done_by = $3 WHERE id = $1",
      [id, today, actor.id],
    );
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "deadline", id },
        objectLabel: `${r.internal_number} ${ART_TITEL[r.kind]} ${formatDate(r.due_date)}`,
        parent: { type: "case", id: r.case_id },
        before: { Status: "offen", "Erledigt am": null, "Erledigt von": null },
        after: {
          Status: "erledigt",
          "Erledigt am": formatDate(today),
          "Erledigt von": actor.email,
        },
      },
      now,
    );
    return { ok: true, id };
  }, "completeDeadline").catch((error: unknown): CompleteResult => {
    if (error instanceof AuditWriteError)
      return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
    throw error;
  });
}

/**
 * Frist mit Pflichtgrund stornieren; Datum ist der heutige Tag in Berlin (REQ-044, 1 bis 5).
 * Stornierte Fristen fallen aus Fälligkeitsliste und Zahlen, weil diese nur offene zählen.
 */
export async function cancelDeadline(
  actor: SessionUser,
  deadlineId: unknown,
  input: Record<string, unknown>,
  now: Date = new Date(),
): Promise<CancelResult> {
  requireWriter(actor);
  const grund = typeof input.grund === "string" ? input.grund.trim() : "";
  if (grund === "") return { ok: false, felder: { grund: M.grundFehlt } };
  if ([...grund].length > GRUND_MAX) return { ok: false, felder: { grund: M.grundZuLang } };
  const id = parseId(deadlineId);
  if (id === null) return { ok: false, fehler: M.fristNichtGefunden };
  const today = berlinToday(now);
  return withTransaction(async (client): Promise<CancelResult> => {
    const { rows } = await client.query<{
      case_id: number;
      kind: DeadlineKind;
      due_date: string;
      status: string;
      internal_number: string;
    }>(
      `SELECT d.case_id, d.kind, to_char(d.due_date, 'YYYY-MM-DD') AS due_date, d.status,
              c.internal_number
       FROM deadlines d JOIN cases c ON c.id = d.case_id
       WHERE d.id = $1 FOR UPDATE OF d`,
      [id],
    );
    const r = rows[0];
    if (!r) return { ok: false, fehler: M.fristNichtGefunden };
    if (r.status === "done") return { ok: false, fehler: M.schonErledigt };
    if (r.status === "cancelled") return { ok: false, fehler: M.schonStorniert };
    await client.query(
      `UPDATE deadlines SET status = 'cancelled', cancelled_date = $2, cancelled_by = $3,
              cancel_reason = $4
       WHERE id = $1`,
      [id, today, actor.id, grund],
    );
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "deadline", id },
        objectLabel: `${r.internal_number} ${ART_TITEL[r.kind]} ${formatDate(r.due_date)}`,
        parent: { type: "case", id: r.case_id },
        before: { Status: "offen", "Storniert am": null, "Storniert von": null, Grund: null },
        after: {
          Status: "storniert",
          "Storniert am": formatDate(today),
          "Storniert von": actor.email,
          Grund: grund,
        },
      },
      now,
    );
    return { ok: true, id };
  }, "cancelDeadline").catch((error: unknown): CancelResult => {
    if (error instanceof AuditWriteError)
      return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
    throw error;
  });
}

/** Fristen einer Akte, nach Fälligkeit aufsteigend (REQ-040, 9; REQ-041, 6). */
export async function listCaseDeadlines(
  actor: SessionUser,
  caseId: unknown,
  now: Date = new Date(),
): Promise<Deadline[]> {
  requireReader(actor);
  const id = parseId(caseId);
  if (id === null) return [];
  return withTransaction(async (client) => {
    const { rows } = await client.query<Deadline>(
      `SELECT d.id, d.kind, to_char(d.due_date, 'YYYY-MM-DD') AS "dueDate", d.description, d.status,
              to_char(d.done_date, 'YYYY-MM-DD') AS "doneDate", u.email AS "doneBy",
              to_char(d.cancelled_date, 'YYYY-MM-DD') AS "cancelledDate",
              s.email AS "cancelledBy", d.cancel_reason AS "cancelReason",
              d.fee_year AS "feeYear", d.amount::text AS amount, d.currency,
              (d.status = 'open' AND d.due_date < $2::date) AS overdue
       FROM deadlines d LEFT JOIN users u ON u.id = d.done_by
            LEFT JOIN users s ON s.id = d.cancelled_by
       WHERE d.case_id = $1
       ORDER BY d.due_date, d.id`,
      [id, berlinToday(now)],
    );
    return rows;
  }, "listCaseDeadlines");
}

/** Unbekannte Filterwerte werden ignoriert (REQ-042, 5). */
export function parseDueFilter(raw: Record<string, unknown>): DueFilter {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const country = str(raw.country).toUpperCase();
  return {
    kind: isDeadlineKind(raw.kind) ? raw.kind : null,
    country: isOfficeCode(country) ? country : null,
    text: str(raw.case),
  };
}

/** Offene Fristen: überfällige und die der nächsten 90 Tage, aufsteigend (REQ-042, 1, 2, 6). */
export async function listDueDeadlines(
  actor: SessionUser,
  raw: Record<string, unknown>,
  now: Date = new Date(),
): Promise<DueDeadline[]> {
  requireReader(actor);
  const f = parseDueFilter(raw);
  return withTransaction(async (client) => {
    const { rows } = await client.query<DueDeadline>(
      `SELECT d.id, d.kind, to_char(d.due_date, 'YYYY-MM-DD') AS "dueDate", d.description, d.status,
              NULL AS "doneDate", NULL AS "doneBy", NULL AS "cancelledDate",
              NULL AS "cancelledBy", NULL AS "cancelReason", d.fee_year AS "feeYear",
              d.amount::text AS amount, d.currency, (d.due_date < $1::date) AS overdue,
              c.id AS "caseId", c.internal_number AS "internalNumber", c.title, c.country
       FROM deadlines d JOIN cases c ON c.id = d.case_id
       WHERE d.status = 'open' AND d.due_date <= $1::date + 90
         AND ($2::text IS NULL OR d.kind = $2)
         AND ($3::text IS NULL OR c.country = $3)
         AND (c.internal_number ILIKE $4 OR c.title ILIKE $4)
       ORDER BY d.due_date, c.internal_number, d.id`,
      [berlinToday(now), f.kind, f.country, `%${escapeLike(f.text)}%`],
    );
    return rows;
  }, "listDueDeadlines");
}

const FRIST_SORT_SQL: Record<string, string> = {
  faellig: "d.due_date",
  art: "d.kind",
  akte: "c.internal_number",
  land: "c.country",
};
export const FRISTEN_SORTIERUNG = Object.keys(FRIST_SORT_SQL);
export const FRISTEN_STANDARD: Sortierung = { schluessel: "faellig", richtung: "asc" };

/** Seitenweise Fälligkeitsliste (REQ-134): 50 je Seite, sortierbar, mit Gesamtzahl. */
export async function listDueDeadlinesPage(
  actor: SessionUser,
  raw: Record<string, unknown>,
  anfrage: { seite?: unknown; sortierung?: unknown; richtung?: unknown } = {},
  now: Date = new Date(),
): Promise<Seite<DueDeadline>> {
  requireReader(actor);
  const f = parseDueFilter(raw);
  const sortierung = parseSortierung(anfrage, FRISTEN_SORTIERUNG, FRISTEN_STANDARD);
  const spalte = FRIST_SORT_SQL[sortierung.schluessel] as string;
  const richtung = sortierung.richtung === "desc" ? "DESC" : "ASC";
  const where = `d.status = 'open' AND d.due_date <= $1::date + 90
         AND ($2::text IS NULL OR d.kind = $2)
         AND ($3::text IS NULL OR c.country = $3)
         AND (c.internal_number ILIKE $4 OR c.title ILIKE $4)`;
  const params = [berlinToday(now), f.kind, f.country, `%${escapeLike(f.text)}%`];
  return withTransaction(async (client) => {
    const { rows: z } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM deadlines d JOIN cases c ON c.id = d.case_id WHERE ${where}`,
      params,
    );
    const gesamt = (z[0] as { n: number }).n;
    const info = seitenInfo(gesamt, parseSeite(anfrage.seite));
    const { rows } = await client.query<DueDeadline>(
      `SELECT d.id, d.kind, to_char(d.due_date, 'YYYY-MM-DD') AS "dueDate", d.description, d.status,
              NULL AS "doneDate", NULL AS "doneBy", NULL AS "cancelledDate",
              NULL AS "cancelledBy", NULL AS "cancelReason", d.fee_year AS "feeYear",
              d.amount::text AS amount, d.currency, (d.due_date < $1::date) AS overdue,
              c.id AS "caseId", c.internal_number AS "internalNumber", c.title, c.country
       FROM deadlines d JOIN cases c ON c.id = d.case_id
       WHERE ${where}
       ORDER BY ${spalte} ${richtung}, d.due_date, c.internal_number, d.id
       LIMIT ${SEITENGROESSE} OFFSET ${info.offset}`,
      params,
    );
    return paginiere(rows, gesamt, info.seite, info.seitenzahl, sortierung);
  }, "listDueDeadlinesPage");
}

/** Anzahl überfälliger und in 14 Tagen fälliger offener Fristen (REQ-043). */
export async function countReminders(
  actor: SessionUser,
  now: Date = new Date(),
): Promise<{ overdue: number; soon: number }> {
  requireReader(actor);
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ overdue: number; soon: number }>(
      `SELECT count(*) FILTER (WHERE due_date < $1::date)::int AS overdue,
              count(*) FILTER (WHERE due_date >= $1::date)::int AS soon
       FROM deadlines WHERE status = 'open' AND due_date <= $1::date + 14`,
      [berlinToday(now)],
    );
    return rows[0] as { overdue: number; soon: number };
  }, "countReminders");
}
