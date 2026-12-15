import { createHash, randomBytes } from "node:crypto";
import type { ClientBase } from "pg";
import { recordAudit } from "../audit/record";
import { query, withTransaction } from "../db/pool";
import type { Role, SessionUser } from "./roles";

export const SITZUNG_INAKTIV_MS = 8 * 60 * 60 * 1000;

export function isSessionAlive(lastActivity: Date, now: Date): boolean {
  return now.getTime() - lastActivity.getTime() < SITZUNG_INAKTIV_MS;
}

/** Höchstdauer einer Sitzung ab der Anmeldung (REQ-009): 7 × 24 Stunden. */
export const SITZUNG_HOECHSTDAUER_MS = 7 * 24 * 60 * 60 * 1000;

/** Wahr, solange seit der Anmeldung weniger als 7 Tage vergangen sind (an der Grenze beendet). */
export function isWithinMaxAge(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() < SITZUNG_HOECHSTDAUER_MS;
}

/** Sitzung besteht: weniger als 8 h ohne Aktivität (REQ-001, 6) und jünger als 7 Tage (REQ-009). */
export function isSessionValid(createdAt: Date, lastActivity: Date, now: Date): boolean {
  return isSessionAlive(lastActivity, now) && isWithinMaxAge(createdAt, now);
}

export function isWellFormedToken(s: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(s);
}

function hashToken(token: string): Buffer {
  return createHash("sha256").update(Buffer.from(token, "base64url")).digest();
}

/** Legt eine Sitzung an und liefert das Token (nur dessen SHA-256 wird gespeichert). */
export async function createSession(
  client: ClientBase,
  userId: number,
  now: Date,
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await client.query(
    "INSERT INTO sessions (token_hash, user_id, created_at, last_activity) VALUES ($1, $2, $3, $3)",
    [hashToken(token), userId, now],
  );
  return token;
}

/**
 * Löscht alle Sitzungen des Benutzers außer der zu `keepToken` (REQ-007, 3). Fehlt das Token
 * oder ist es schlecht geformt, werden alle gelöscht (sicherer Standard). Läuft im Client des
 * Aufrufers, also in dessen Transaktion.
 */
export async function endOtherSessions(
  client: ClientBase,
  userId: number,
  keepToken: string | undefined,
): Promise<number> {
  const result =
    keepToken !== undefined && isWellFormedToken(keepToken)
      ? await client.query("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [
          userId,
          hashToken(keepToken),
        ])
      : await client.query("DELETE FROM sessions WHERE user_id = $1", [userId]);
  return result.rowCount ?? 0;
}

type SessionJoin = {
  created_at: Date;
  user_id: number;
  email: string;
  role: Role;
  active: boolean;
  must_change_password: boolean;
  last_activity: Date;
};

/**
 * Löst ein Token zur Sitzung auf. Fehlendes oder schlecht geformtes Token: null ohne
 * Datenbankzugriff. Abgelaufene Sitzung (8 h ohne Aktivität oder 7 Tage seit der Anmeldung)
 * oder deaktivierter Benutzer: Zeile löschen, null.
 * Sonst last_activity auf `now` setzen. Datenbankfehler werden als DatabaseUnavailableError
 * weitergegeben (nie als "nicht angemeldet").
 */
export async function resolveSession(
  token: string | undefined,
  now: Date,
): Promise<SessionUser | null> {
  if (token === undefined || !isWellFormedToken(token)) return null;
  const hash = hashToken(token);
  return withTransaction(async (client) => {
    const { rows } = await client.query<SessionJoin>(
      `SELECT s.created_at, s.last_activity, u.id AS user_id, u.email, u.role, u.active, u.must_change_password
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1 FOR UPDATE OF s`,
      [hash],
    );
    const row = rows[0];
    if (!row) return null;
    if (!row.active || !isSessionValid(row.created_at, row.last_activity, now)) {
      await client.query("DELETE FROM sessions WHERE token_hash = $1", [hash]);
      return null;
    }
    await client.query("UPDATE sessions SET last_activity = $2 WHERE token_hash = $1", [hash, now]);
    return {
      id: row.user_id,
      email: row.email,
      role: row.role,
      mustChangePassword: row.must_change_password,
    };
  }, "resolveSession");
}

/** Beendet die Sitzung (Zeile löschen); idempotent, fehlendes oder ungültiges Token ist kein Fehler. */
export async function endSession(token: string | undefined): Promise<void> {
  if (token === undefined || !isWellFormedToken(token)) return;
  await query("DELETE FROM sessions WHERE token_hash = $1", [hashToken(token)], "endSession");
}

/**
 * Abmeldung (REQ-013, 4; REQ-103, 7 und 9): Sitzung löschen, danach in eigener Transaktion der
 * Eintrag "Abmeldung" (nur, wenn wirklich eine Sitzung gelöscht wurde). Ein Fehler beim Eintrag
 * wird nur im Betriebsprotokoll gemeldet; die Abmeldung gelingt trotzdem.
 */
export async function logout(
  user: { id: number; email: string },
  token: string | undefined,
  now: Date,
): Promise<void> {
  if (token === undefined || !isWellFormedToken(token)) return;
  const deleted = await query(
    "DELETE FROM sessions WHERE token_hash = $1 AND user_id = $2",
    [hashToken(token), user.id],
    "logout",
  );
  if (deleted.rowCount !== 1) return;
  try {
    await withTransaction(
      (client) =>
        recordAudit(
          client,
          {
            actor: { id: user.id, label: user.email },
            action: "logout",
            objectType: "login",
            objectId: null,
            objectLabel: null,
            changes: [],
          },
          now,
        ),
      "logout/audit",
    );
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    console.error(
      `Abmeldung: Protokolleintrag konnte nicht gespeichert werden (Benutzer-ID ${user.id}, Fehlercode ${typeof code === "string" ? code : "-"}).`,
    );
  }
}
