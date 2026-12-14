import type { ClientBase } from "pg";
import { withTransaction } from "../db/pool";
import {
  ForbiddenError,
  ROLLEN_ADMIN,
  authorize,
  type Role,
  type SessionUser,
} from "../auth/roles";
import { parseCursor, type ProtokollFilter } from "./filter";
import { MELDUNG_AUDIT } from "./messages";
import {
  AKTION_TITEL,
  OBJEKTTYP_TITEL,
  SYSTEMTYPEN,
  type AuditAction,
  type Change,
} from "./record";

export type { ProtokollFilter } from "./filter";

export type ProtokollEintrag = {
  id: string;
  zeitpunkt: Date;
  zeitpunktText: string;
  benutzer: string;
  aktion: AuditAction;
  aktionText: string;
  objektTyp: string;
  objektTypText: string;
  objektId: number | null;
  objekt: string | null;
  aenderungen: Change[];
};
export type Seite = { eintraege: ProtokollEintrag[]; weiter: string | null };

export type HistorienTyp = {
  objektTyp: string;
  rollen: readonly Role[];
  existiert(client: ClientBase, id: number): Promise<boolean>;
};

const SEITENGROESSE = 50;
const MAX_ID = 2_147_483_647;

type Row = {
  id: string;
  occurred_at: Date;
  zeitpunkt_text: string;
  actor_label: string;
  action: AuditAction;
  object_type: string;
  object_id: number | null;
  object_label: string | null;
  changes: Change[];
};

const SELECT_COLUMNS = `id, occurred_at, actor_label, action, object_type, object_id, object_label,
  changes, to_char(occurred_at AT TIME ZONE 'Europe/Berlin', 'DD.MM.YYYY HH24:MI:SS') AS zeitpunkt_text`;

function toSeite(rows: Row[]): Seite {
  const shown = rows.slice(0, SEITENGROESSE);
  const last = shown[shown.length - 1];
  return {
    eintraege: shown.map((r) => ({
      id: r.id,
      zeitpunkt: r.occurred_at,
      zeitpunktText: r.zeitpunkt_text,
      benutzer: r.actor_label,
      aktion: r.action,
      aktionText: AKTION_TITEL[r.action],
      objektTyp: r.object_type,
      objektTypText: OBJEKTTYP_TITEL[r.object_type] ?? r.object_type,
      objektId: r.object_id,
      objekt: r.object_label,
      aenderungen: r.changes,
    })),
    weiter: rows.length > SEITENGROESSE && last ? last.id : null,
  };
}

export async function listAuditEntries(
  actor: SessionUser,
  filter: ProtokollFilter,
  nach: string | null,
): Promise<{ ok: true; seite: Seite } | { ok: false; fehler: string[] }> {
  if (!authorize(actor, ROLLEN_ADMIN).ok) throw new ForbiddenError();
  const cursor = parseCursor(nach);
  return withTransaction(async (client) => {
    let email: string | null = null;
    if (filter.benutzerId !== null) {
      const { rows } = await client.query<{ email: string }>(
        "SELECT email FROM users WHERE id = $1",
        [filter.benutzerId],
      );
      if (!rows[0]) return { ok: false as const, fehler: [MELDUNG_AUDIT.benutzerUnbekannt] };
      email = rows[0].email;
    }
    if (filter.kontoId != null) {
      const { rows } = await client.query("SELECT 1 FROM users WHERE id = $1", [filter.kontoId]);
      if (!rows[0]) return { ok: false as const, fehler: [MELDUNG_AUDIT.benutzerUnbekannt] };
    }
    const run = async (c: string | null): Promise<Row[]> => {
      const { rows } = await client.query<Row>(
        `SELECT ${SELECT_COLUMNS}
         FROM audit_log
         WHERE ($1::int IS NULL OR actor_id = $1
                OR (actor_id IS NULL AND action = 'login_failed' AND actor_label = $2::text))
           AND ($7::int IS NULL OR (object_type = 'user' AND object_id = $7))
           AND ($3::text IS NULL OR object_type = $3)
           AND ($4::date IS NULL OR occurred_at >= ($4::date)::timestamp AT TIME ZONE 'Europe/Berlin')
           AND ($5::date IS NULL OR occurred_at < ($5::date + 1)::timestamp AT TIME ZONE 'Europe/Berlin')
           AND ($6::bigint IS NULL OR (occurred_at, id) < (SELECT occurred_at, id FROM audit_log WHERE id = $6::bigint))
         ORDER BY occurred_at DESC, id DESC
         LIMIT ${SEITENGROESSE + 1}`,
        [
          filter.benutzerId,
          email,
          filter.objektTyp,
          filter.von,
          filter.bis,
          c,
          filter.kontoId ?? null,
        ],
      );
      return rows;
    };
    let rows = await run(cursor);
    if (cursor !== null && rows.length === 0) rows = await run(null);
    return { ok: true as const, seite: toSeite(rows) };
  }, "listAuditEntries");
}

function parseObjectId(v: unknown): number | null {
  const n =
    typeof v === "number" ? v : typeof v === "string" && /^[0-9]{1,10}$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= MAX_ID ? n : null;
}

export async function readObjectHistory(
  actor: SessionUser,
  typ: HistorienTyp,
  objektId: unknown,
  nach: string | null,
): Promise<{ ok: true; seite: Seite } | { ok: false; fehler: string }> {
  if (!authorize(actor, typ.rollen).ok) throw new ForbiddenError();
  if ((SYSTEMTYPEN as readonly string[]).includes(typ.objektTyp)) {
    throw new Error("Für Systemtypen gibt es keine Historie.");
  }
  const id = parseObjectId(objektId);
  if (id === null) return { ok: false, fehler: MELDUNG_AUDIT.objektNichtGefunden };
  const cursor = parseCursor(nach);
  return withTransaction(async (client) => {
    let exists = await typ.existiert(client, id);
    if (!exists) {
      const { rowCount } = await client.query(
        `SELECT 1 FROM audit_log WHERE object_type = $1 AND object_id = $2
           AND object_type NOT IN ('login', 'user') LIMIT 1`,
        [typ.objektTyp, id],
      );
      exists = (rowCount ?? 0) > 0;
    }
    if (!exists) return { ok: false as const, fehler: MELDUNG_AUDIT.objektNichtGefunden };
    const run = async (c: string | null): Promise<Row[]> => {
      const { rows } = await client.query<Row>(
        `SELECT ${SELECT_COLUMNS}
         FROM audit_log
         WHERE ((object_type = $1 AND object_id = $2) OR (parent_type = $1 AND parent_id = $2))
           AND object_type NOT IN ('login', 'user')
           AND ($3::bigint IS NULL OR (occurred_at, id) < (SELECT occurred_at, id FROM audit_log WHERE id = $3::bigint))
         ORDER BY occurred_at DESC, id DESC
         LIMIT ${SEITENGROESSE + 1}`,
        [typ.objektTyp, id, c],
      );
      return rows;
    };
    let rows = await run(cursor);
    if (cursor !== null && rows.length === 0) rows = await run(null);
    return { ok: true as const, seite: toSeite(rows) };
  }, "readObjectHistory");
}
