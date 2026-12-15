import type { PoolClient } from "pg";
import { parseGermanDate as parseDate } from "../audit/filter";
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
import { countryName } from "../parties/countries";
import { escapeLike } from "../parties/validation";
import {
  SEITENGROESSE,
  paginiere,
  parseSeite,
  parseSortierung,
  seitenInfo,
  type Seite,
  type Sortierung,
} from "../listen";
import { MELDUNG_AKTEN as M } from "./messages";
import {
  STATUS_TITEL,
  TYP_TITEL,
  formatDate,
  isCaseStatus,
  parseCaseFilter,
  parseCaseInput,
  type CaseFieldErrors,
  type CaseFilter,
  type CaseInput,
  type CaseStatus,
} from "./validation";

export type Case = CaseInput & {
  id: number;
  internalNumber: string;
  status: CaseStatus;
  statusDate: string;
};
export type StatusFieldErrors = { status?: string; statusDate?: string };
export type StatusResult =
  { ok: true; id: number } | { ok: false; fehler: string; felder?: StatusFieldErrors };
export type CaseResult =
  { ok: true; id: number } | { ok: false; fehler: string; felder?: CaseFieldErrors };

const MAX_ID = 2_147_483_647; // integer-Spalte
const DATE = (col: string) => `to_char(${col}, 'YYYY-MM-DD')`;
const SELECT = `SELECT id, internal_number AS "internalNumber", type, title, country, status,
  ${DATE("status_date")} AS "statusDate", official_number AS "officialNumber",
  ${DATE("filing_date")} AS "filingDate", ${DATE("publication_date")} AS "publicationDate",
  ${DATE("grant_date")} AS "grantDate" FROM cases`;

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

/** Heutiger Kalendertag in Berlin als "JJJJ-MM-TT" (Art. 13: Datum ohne Uhrzeit). */
export function berlinToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Werte als Anzeigetext, wie das Protokoll sie dauerhaft zeigt (Audit-Design). */
function auditRecord(c: CaseInput & { status: CaseStatus; statusDate: string }): AuditRecord {
  return {
    Typ: TYP_TITEL[c.type],
    Titel: c.title,
    Land: `${countryName(c.country)} (${c.country})`,
    "Amtliches Aktenzeichen": c.officialNumber,
    Anmeldedatum: c.filingDate ? formatDate(c.filingDate) : null,
    Veröffentlichungsdatum: c.publicationDate ? formatDate(c.publicationDate) : null,
    Erteilungsdatum: c.grantDate ? formatDate(c.grantDate) : null,
    Status: STATUS_TITEL[c.status],
    Statusdatum: formatDate(c.statusDate),
  };
}

/** Übersetzt Fehler beim Speichern (Rollback ist bereits erfolgt). */
function speicherFehler(error: unknown): CaseResult {
  if (error instanceof AuditWriteError) {
    return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
  }
  const e = error as { code?: unknown; constraint?: unknown } | null;
  if (e?.code === "23505" && e.constraint === "cases_official_number_uq") {
    return {
      ok: false,
      fehler: M.aktenzeichenVergeben,
      felder: { officialNumber: M.aktenzeichenVergeben },
    };
  }
  throw error;
}

/** Nächste interne Nummer "JJJJ-NNNN"; die Zeile des Jahres sperrt gleichzeitige Anlegen bis zum Commit. */
async function nextInternalNumber(client: PoolClient, year: number): Promise<string> {
  const { rows } = await client.query<{ last_number: number }>(
    `INSERT INTO case_counters (year, last_number) VALUES ($1, 1)
     ON CONFLICT (year) DO UPDATE SET last_number = case_counters.last_number + 1
     RETURNING last_number`,
    [year],
  );
  const n = (rows[0] as { last_number: number }).last_number;
  return `${year}-${String(n).padStart(4, "0")}`;
}

export async function createCase(
  actor: SessionUser,
  input: Record<string, unknown>,
  now: Date = new Date(),
): Promise<CaseResult> {
  requireWriter(actor);
  const parsed = parseCaseInput(input);
  if (!parsed.ok) return parsed;
  const c = parsed.value;
  const today = berlinToday(now);
  return withTransaction(async (client): Promise<CaseResult> => {
    const internalNumber = await nextInternalNumber(client, Number(today.slice(0, 4)));
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO cases (internal_number, type, title, country, status, status_date,
                          official_number, filing_date, publication_date, grant_date)
       VALUES ($1, $2, $3, $4, 'in_preparation', $5, $6, $7, $8, $9) RETURNING id`,
      [
        internalNumber,
        c.type,
        c.title,
        c.country,
        today,
        c.officialNumber,
        c.filingDate,
        c.publicationDate,
        c.grantDate,
      ],
    );
    const id = (rows[0] as { id: number }).id;
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "case", id },
        objectLabel: `${internalNumber} ${c.title}`,
        before: null,
        after: auditRecord({ ...c, status: "in_preparation", statusDate: today }),
      },
      now,
    );
    return { ok: true, id };
  }, "createCase").catch(speicherFehler);
}

export async function updateCase(
  actor: SessionUser,
  caseId: unknown,
  input: Record<string, unknown>,
  now: Date = new Date(),
): Promise<CaseResult> {
  requireWriter(actor);
  const id = parseId(caseId);
  if (id === null) return { ok: false, fehler: M.nichtGefunden };
  const parsed = parseCaseInput(input);
  if (!parsed.ok) return parsed;
  const c = parsed.value;
  return withTransaction(async (client): Promise<CaseResult> => {
    const { rows } = await client.query<Case>(`${SELECT} WHERE id = $1 FOR UPDATE`, [id]);
    const before = rows[0];
    if (!before) return { ok: false, fehler: M.nichtGefunden };
    await client.query(
      `UPDATE cases SET type = $2, title = $3, country = $4, official_number = $5,
                        filing_date = $6, publication_date = $7, grant_date = $8
       WHERE id = $1`,
      [
        id,
        c.type,
        c.title,
        c.country,
        c.officialNumber,
        c.filingDate,
        c.publicationDate,
        c.grantDate,
      ],
    );
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "case", id },
        objectLabel: `${before.internalNumber} ${c.title}`,
        before: auditRecord(before),
        after: auditRecord({ ...c, status: before.status, statusDate: before.statusDate }),
      },
      now,
    );
    return { ok: true, id };
  }, "updateCase").catch(speicherFehler);
}

/** Status ändern (REQ-031). `statusDate` als "TT.MM.JJJJ"; leer bedeutet heute. */
function fehlerAm(feld: keyof StatusFieldErrors, fehler: string): StatusResult {
  return { ok: false, fehler, felder: { [feld]: fehler } };
}

export async function changeCaseStatus(
  actor: SessionUser,
  caseId: unknown,
  input: { status: unknown; statusDate: unknown },
  now: Date = new Date(),
): Promise<StatusResult> {
  requireWriter(actor);
  const id = parseId(caseId);
  if (id === null) return { ok: false, fehler: M.nichtGefunden };
  if (!isCaseStatus(input.status)) return fehlerAm("status", M.statusUngueltig);
  const status = input.status;
  const raw = typeof input.statusDate === "string" ? input.statusDate.trim() : "";
  const date = raw === "" ? berlinToday(now) : parseDate(raw);
  if (date === null) return fehlerAm("statusDate", M.statusdatumUngueltig);
  if (date > berlinToday(now)) return fehlerAm("statusDate", M.statusdatumZukunft);
  return withTransaction(async (client): Promise<StatusResult> => {
    const { rows } = await client.query<Case>(`${SELECT} WHERE id = $1 FOR UPDATE`, [id]);
    const before = rows[0];
    if (!before) return { ok: false, fehler: M.nichtGefunden };
    if (before.status === "lapsed" && status === "filed") {
      return fehlerAm("status", M.erloschenNichtAngemeldet);
    }
    if (status === "filed") {
      const a = await client.query(
        "SELECT 1 FROM case_parties WHERE case_id = $1 AND role = 'applicant' LIMIT 1",
        [id],
      );
      if (a.rowCount === 0) return fehlerAm("status", M.keinAnmelder);
    }
    await client.query(`UPDATE cases SET status = $2, status_date = $3 WHERE id = $1`, [
      id,
      status,
      date,
    ]);
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "case", id },
        objectLabel: `${before.internalNumber} ${before.title}`,
        before: auditRecord(before),
        after: auditRecord({ ...before, status, statusDate: date }),
      },
      now,
    );
    return { ok: true, id };
  }, "changeCaseStatus").catch((e): StatusResult => {
    const r = speicherFehler(e);
    return r.ok ? r : { ok: false, fehler: r.fehler };
  });
}

/** Erlaubte Sortierspalten und ihre SQL-Ausdrücke (nur diese Werte erreichen die Abfrage). */
const SORT_SQL: Record<string, string> = {
  nummer: "internal_number",
  titel: "lower(title)",
  typ: "type",
  land: "country",
  aktenzeichen: "official_number",
  status: "status",
};
export const AKTEN_SORTIERUNG = Object.keys(SORT_SQL);
export const AKTEN_STANDARD: Sortierung = { schluessel: "nummer", richtung: "desc" };

const AKTEN_WHERE = `(internal_number ILIKE $1 OR title ILIKE $1 OR official_number ILIKE $1)
         AND ($2::text IS NULL OR type = $2)
         AND ($3::text IS NULL OR country = $3)
         AND ($4::text IS NULL OR status = $4)`;

/** Suche und Filter (REQ-034); neueste interne Nummer zuerst. Ungeteilt, für interne Zwecke. */
export async function searchCases(
  actor: SessionUser,
  raw: Record<string, unknown>,
): Promise<Case[]> {
  requireReader(actor);
  const f: CaseFilter = parseCaseFilter(raw);
  const like = `%${escapeLike(f.text)}%`;
  return withTransaction(async (client) => {
    const { rows } = await client.query<Case>(
      `${SELECT}
       WHERE ${AKTEN_WHERE}
       ORDER BY internal_number DESC`,
      [like, f.type, f.country, f.status],
    );
    return rows;
  }, "searchCases");
}

/** Seitenweise Akten (REQ-134): 50 je Seite, sortierbar, mit Gesamtzahl. */
export async function searchCasesPage(
  actor: SessionUser,
  raw: Record<string, unknown>,
  anfrage: { seite?: unknown; sortierung?: unknown; richtung?: unknown } = {},
): Promise<Seite<Case>> {
  requireReader(actor);
  const f: CaseFilter = parseCaseFilter(raw);
  const like = `%${escapeLike(f.text)}%`;
  const sortierung = parseSortierung(anfrage, AKTEN_SORTIERUNG, AKTEN_STANDARD);
  const spalte = SORT_SQL[sortierung.schluessel] as string;
  const richtung = sortierung.richtung === "desc" ? "DESC" : "ASC";
  return withTransaction(async (client) => {
    const { rows: z } = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM cases WHERE ${AKTEN_WHERE}`,
      [like, f.type, f.country, f.status],
    );
    const gesamt = (z[0] as { n: number }).n;
    const info = seitenInfo(gesamt, parseSeite(anfrage.seite));
    const { rows } = await client.query<Case>(
      `${SELECT}
       WHERE ${AKTEN_WHERE}
       ORDER BY ${spalte} ${richtung} NULLS LAST, id DESC
       LIMIT ${SEITENGROESSE} OFFSET ${info.offset}`,
      [like, f.type, f.country, f.status],
    );
    return paginiere(rows, gesamt, info.seite, info.seitenzahl, sortierung);
  }, "searchCasesPage");
}

export async function getCase(actor: SessionUser, caseId: unknown): Promise<Case | null> {
  requireReader(actor);
  const id = parseId(caseId);
  if (id === null) return null;
  return withTransaction(async (client) => {
    const { rows } = await client.query<Case>(`${SELECT} WHERE id = $1`, [id]);
    return rows[0] ?? null;
  }, "getCase");
}
