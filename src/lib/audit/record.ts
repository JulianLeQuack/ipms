import type { ClientBase } from "pg";
import { classifyDatabaseError, DatabaseUnavailableError } from "../db/pool";
import { isValidEmail, normalizeEmail } from "../auth/validation";
import { MELDUNG_AUDIT } from "./messages";

export type AuditAction =
  | "created"
  | "updated"
  | "deleted"
  | "password_changed"
  | "login_succeeded"
  | "login_failed"
  | "account_locked"
  | "logout";

export const AKTION_TITEL: Record<AuditAction, string> = {
  created: "angelegt",
  updated: "geändert",
  deleted: "gelöscht",
  password_changed: "Passwort geändert",
  login_succeeded: "Anmeldung erfolgreich",
  login_failed: "Anmeldung fehlgeschlagen",
  account_locked: "Konto gesperrt",
  logout: "Abmeldung",
};

// Objekttypen, die das Gesamtprotokoll im aktuellen Stand kennt (REQ-012, Annahme).
// Fachdaten-Features ergänzen ihren Typ hier.
export const OBJEKTTYP_TITEL: Record<string, string> = {
  login: "Anmeldung",
  user: "Benutzer",
  party: "Beteiligter",
  case: "Akte",
  deadline: "Frist",
  document: "Dokument",
};
// Nie in einer Historie (REQ-102, 11; REQ-103, 8).
export const SYSTEMTYPEN = ["login", "user"] as const;

export type AuditValue = string | null;
export type AuditRecord = Readonly<Record<string, AuditValue>>;
export type Change = { feld: string; alt?: AuditValue; neu?: AuditValue };

export type AuditActor = { id: number | null; label: string };
export function actorFromUser(u: { id: number; email: string }): AuditActor {
  return { id: u.id, label: u.email };
}
export const SYSTEM_ACTOR: AuditActor = { id: null, label: MELDUNG_AUDIT.system };

export function loginAttemptLabel(eingabe: string): string {
  return isValidEmail(eingabe) ? normalizeEmail(eingabe) : MELDUNG_AUDIT.ungueltigeEingabe;
}

export type ObjectRef = { type: string; id: number };

/** Schreibfehler: trägt bewusst weder `cause` noch Werte (pg-`detail` enthält die Zeile). */
export class AuditWriteError extends Error {
  readonly action: string;
  readonly objectType: string;
  readonly code: string | undefined;
  constructor(action: string, objectType: string, code: string | undefined) {
    super(MELDUNG_AUDIT.nichtProtokolliert);
    this.name = "AuditWriteError";
    this.action = action;
    this.objectType = objectType;
    this.code = code;
  }
}

const TYPE_PATTERN = /^[a-z][a-z_]{0,39}$/;

function isForbiddenField(feld: string): boolean {
  const n = feld.toLowerCase().replace(/[\s_-]/g, "");
  return (
    n.includes("passwort") ||
    n.includes("kennwort") ||
    n.includes("password") ||
    n.endsWith("token") ||
    n.includes("sitzungskennung") ||
    n.includes("sitzungsid") ||
    n.includes("sessionid")
  );
}

export type AuditEntryInput = {
  actor: AuditActor;
  action: AuditAction;
  objectType: string;
  objectId: number | null;
  objectLabel: string | null;
  parent?: ObjectRef;
  changes: readonly Change[];
};

/** Fügt genau eine Zeile mit dem Client des Aufrufers ein (Transaktion des Aufrufers). */
export async function recordAudit(
  client: ClientBase,
  eintrag: AuditEntryInput,
  now: Date,
): Promise<void> {
  if (!TYPE_PATTERN.test(eintrag.objectType)) {
    throw new Error("Ungültiger Objekttyp für den Protokolleintrag.");
  }
  if (eintrag.parent) {
    if (!TYPE_PATTERN.test(eintrag.parent.type)) {
      throw new Error("Ungültiger Typ des übergeordneten Objekts.");
    }
    if ((SYSTEMTYPEN as readonly string[]).includes(eintrag.objectType)) {
      throw new Error("Systemtypen haben kein übergeordnetes Objekt.");
    }
  }
  for (const c of eintrag.changes) {
    if (isForbiddenField(c.feld)) {
      throw new Error(`Der Feldname "${c.feld}" darf nicht protokolliert werden.`);
    }
  }
  try {
    await client.query(
      `INSERT INTO audit_log (occurred_at, actor_id, actor_label, action, object_type, object_id,
                              object_label, parent_type, parent_id, changes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
      [
        now,
        eintrag.actor.id,
        eintrag.actor.label,
        eintrag.action,
        eintrag.objectType,
        eintrag.objectId,
        eintrag.objectLabel,
        eintrag.parent?.type ?? null,
        eintrag.parent?.id ?? null,
        JSON.stringify(eintrag.changes),
      ],
    );
  } catch (error) {
    const classified = classifyDatabaseError(error, "recordAudit");
    if (classified instanceof DatabaseUnavailableError) throw classified;
    const code = (error as { code?: unknown } | null)?.code;
    const writeError = new AuditWriteError(
      eintrag.action,
      eintrag.objectType,
      typeof code === "string" ? code : undefined,
    );
    console.error(
      `Protokolleintrag konnte nicht gespeichert werden: Aktion ${eintrag.action}, Objekttyp ${eintrag.objectType}, Fehlercode ${writeError.code ?? "-"}.`,
    );
    throw writeError;
  }
}

export function diffFields(before: AuditRecord, after: AuditRecord): Change[] {
  const changes: Change[] = [];
  const get = (r: AuditRecord, f: string): AuditValue =>
    Object.prototype.hasOwnProperty.call(r, f) ? (r[f] ?? null) : null;
  const fields = [
    ...Object.keys(after),
    ...Object.keys(before).filter((f) => !Object.hasOwn(after, f)),
  ];
  for (const feld of fields) {
    const alt = get(before, feld);
    const neu = get(after, feld);
    if (alt !== neu) changes.push({ feld, alt, neu });
  }
  return changes;
}

export async function recordChange(
  client: ClientBase,
  eingabe: {
    actor: AuditActor;
    object: ObjectRef;
    objectLabel: string;
    parent?: ObjectRef;
    before: AuditRecord | null;
    after: AuditRecord | null;
  },
  now: Date,
): Promise<boolean> {
  const { before, after } = eingabe;
  let action: AuditAction;
  let changes: Change[];
  if (before === null && after === null) {
    throw new Error("recordChange: weder vorher noch nachher angegeben.");
  } else if (before === null) {
    action = "created";
    changes = Object.entries(after ?? {}).map(([feld, neu]) => ({ feld, neu }));
  } else if (after === null) {
    action = "deleted";
    changes = Object.entries(before).map(([feld, alt]) => ({ feld, alt }));
  } else {
    action = "updated";
    changes = diffFields(before, after);
    if (changes.length === 0) return false;
  }
  await recordAudit(
    client,
    {
      actor: eingabe.actor,
      action,
      objectType: eingabe.object.type,
      objectId: eingabe.object.id,
      objectLabel: eingabe.objectLabel,
      parent: eingabe.parent,
      changes,
    },
    now,
  );
  return true;
}
