import type { PoolClient } from "pg";
import { MELDUNG_AUDIT } from "../audit/messages";
import { AuditWriteError, actorFromUser, recordAudit, recordChange } from "../audit/record";
import { withTransaction } from "../db/pool";
import { MELDUNG } from "./messages";
import { evaluateAttempt } from "./lockout";
import { hashPassword, verifyPassword } from "./password";
import {
  ForbiddenError,
  ROLLEN_ADMIN,
  ROLLEN_ALLE,
  ROLLEN_TITEL,
  authorize,
  type Role,
  type SessionUser,
} from "./roles";
import { endOtherSessions } from "./session";
import { isPasswordLongEnough, isValidEmail, normalizeEmail, parseRole } from "./validation";

export type UserRow = { id: number; email: string; role: Role; active: boolean };
export type Result = { ok: true } | { ok: false; fehler: string };

const MAX_ID = 2_147_483_647; // integer-Spalte

/** Übersetzt einen nicht speicherbaren Protokolleintrag (Rollback ist bereits erfolgt). */
function auditFehler(error: unknown): Result {
  if (error instanceof AuditWriteError)
    return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
  throw error;
}

/** Zweite serverseitige Linie: nur Admins ohne ausstehenden Passwortwechsel verwalten Benutzer. */
function requireAdmin(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_ADMIN).ok) throw new ForbiddenError();
}

function parseUserId(id: unknown): number | null {
  return typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;
}

export async function listUsers(actor: SessionUser): Promise<UserRow[]> {
  requireAdmin(actor);
  return withTransaction(async (client) => {
    const { rows } = await client.query<UserRow>(
      "SELECT id, email, role, active FROM users ORDER BY id",
    );
    return rows;
  }, "listUsers");
}

export async function createUser(
  actor: SessionUser,
  input: { email: unknown; role: unknown; password: unknown },
  now: Date = new Date(),
): Promise<Result> {
  requireAdmin(actor);
  if (typeof input.email !== "string" || !isValidEmail(input.email)) {
    return { ok: false, fehler: MELDUNG.emailUngueltig };
  }
  const role = parseRole(input.role);
  if (role === null) return { ok: false, fehler: MELDUNG.rolleUngueltig };
  if (typeof input.password !== "string" || !isPasswordLongEnough(input.password)) {
    return { ok: false, fehler: MELDUNG.passwortZuKurz };
  }
  const email = normalizeEmail(input.email);
  const hash = await hashPassword(input.password);
  try {
    await withTransaction(async (client) => {
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO users (email, password_hash, role, active, must_change_password)
         VALUES ($1, $2, $3, true, true) RETURNING id`,
        [email, hash, role],
      );
      await recordChange(
        client,
        {
          actor: actorFromUser(actor),
          object: { type: "user", id: (rows[0] as { id: number }).id },
          objectLabel: email,
          before: null,
          after: { "E-Mail": email, Rolle: ROLLEN_TITEL[role], Status: "aktiv" },
        },
        now,
      );
    }, "createUser");
  } catch (error) {
    if (!(error instanceof AuditWriteError) && (error as { code?: string }).code === "23505") {
      return { ok: false, fehler: MELDUNG.emailVergeben };
    }
    return auditFehler(error);
  }
  return { ok: true };
}

type Target = { id: number; email: string; role: Role; active: boolean };

/**
 * Sperrt alle aktiven Admins (feste Reihenfolge, serialisiert konkurrierende Änderungen) und
 * lädt den Zielbenutzer. Liefert die Zahl aktiver Admins und das Ziel.
 */
async function lockAdminsAndLoadTarget(
  client: PoolClient,
  userId: number,
): Promise<{ activeAdmins: number; target: Target | undefined }> {
  const admins = await client.query(
    "SELECT id FROM users WHERE role = 'admin' AND active ORDER BY id FOR UPDATE",
  );
  const { rows } = await client.query<Target>(
    "SELECT id, email, role, active FROM users WHERE id = $1 FOR UPDATE",
    [userId],
  );
  return { activeAdmins: admins.rowCount ?? 0, target: rows[0] };
}

export async function changeRole(
  actor: SessionUser,
  userId: unknown,
  role: unknown,
  now: Date = new Date(),
): Promise<Result> {
  requireAdmin(actor);
  const id = parseUserId(userId);
  if (id === null) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
  const newRole = parseRole(role);
  if (newRole === null) return { ok: false, fehler: MELDUNG.rolleUngueltig };
  return withTransaction(async (client): Promise<Result> => {
    const { activeAdmins, target } = await lockAdminsAndLoadTarget(client, id);
    if (!target) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
    const losesAdmin = target.role === "admin" && target.active && newRole !== "admin";
    if (losesAdmin && activeAdmins <= 1) return { ok: false, fehler: MELDUNG.letzterAdmin };
    if (target.role === newRole) return { ok: true };
    await client.query("UPDATE users SET role = $2 WHERE id = $1", [id, newRole]);
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "user", id },
        objectLabel: target.email,
        before: { Rolle: ROLLEN_TITEL[target.role] },
        after: { Rolle: ROLLEN_TITEL[newRole] },
      },
      now,
    );
    return { ok: true };
  }, "changeRole").catch(auditFehler);
}

export async function deactivateUser(
  actor: SessionUser,
  userId: unknown,
  now: Date = new Date(),
): Promise<Result> {
  requireAdmin(actor);
  const id = parseUserId(userId);
  if (id === null) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
  return withTransaction(async (client): Promise<Result> => {
    const { activeAdmins, target } = await lockAdminsAndLoadTarget(client, id);
    if (!target) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
    if (!target.active) return { ok: true };
    if (target.role === "admin" && activeAdmins <= 1) {
      return { ok: false, fehler: MELDUNG.letzterAdmin };
    }
    await client.query("UPDATE users SET active = false WHERE id = $1", [id]);
    await client.query("DELETE FROM sessions WHERE user_id = $1", [id]);
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "user", id },
        objectLabel: target.email,
        before: { Status: "aktiv" },
        after: { Status: "deaktiviert" },
      },
      now,
    );
    return { ok: true };
  }, "deactivateUser").catch(auditFehler);
}

/**
 * Pflicht-Passwortwechsel (REQ-005). Der Zustand wird unter Zeilensperre aus der Datenbank
 * gelesen, nicht aus `user`; so ändern zwei gleichzeitige Absendungen höchstens einmal.
 */
export async function changeInitialPassword(
  user: SessionUser,
  newPassword: unknown,
  now: Date = new Date(),
): Promise<Result> {
  if (typeof newPassword !== "string" || !isPasswordLongEnough(newPassword)) {
    return { ok: false, fehler: MELDUNG.passwortZuKurz };
  }
  return withTransaction(async (client): Promise<Result> => {
    const { rows } = await client.query<{ password_hash: string; must_change_password: boolean }>(
      "SELECT password_hash, must_change_password FROM users WHERE id = $1 AND active FOR UPDATE",
      [user.id],
    );
    const row = rows[0];
    if (!row || !row.must_change_password) {
      return { ok: false, fehler: MELDUNG.passwortwechselNichtNoetig };
    }
    if (await verifyPassword(newPassword, row.password_hash)) {
      return { ok: false, fehler: MELDUNG.passwortGleich };
    }
    const hash = await hashPassword(newPassword);
    const updated = await client.query(
      "UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1 AND must_change_password",
      [user.id, hash],
    );
    if (updated.rowCount === 1) {
      await recordAudit(
        client,
        {
          actor: actorFromUser(user),
          action: "password_changed",
          objectType: "user",
          objectId: user.id,
          objectLabel: user.email,
          changes: [],
        },
        now,
      );
    }
    return { ok: true };
  }, "changeInitialPassword").catch(auditFehler);
}

/**
 * Passwort eines anderen Benutzers zurücksetzen (REQ-006): neues Startpasswort, Pflicht zum
 * Wechsel, Sperre und Fehlversuche aufgehoben, alle Sitzungen beendet; `active` bleibt.
 */
export async function resetPassword(
  actor: SessionUser,
  userId: unknown,
  newPassword: unknown,
  now: Date = new Date(),
): Promise<Result> {
  requireAdmin(actor);
  const id = parseUserId(userId);
  if (id === null) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
  if (id === actor.id) return { ok: false, fehler: MELDUNG.eigenesPasswortZuruecksetzen };
  if (typeof newPassword !== "string" || !isPasswordLongEnough(newPassword)) {
    return { ok: false, fehler: MELDUNG.passwortZuKurz };
  }
  const hash = await hashPassword(newPassword);
  return withTransaction(async (client): Promise<Result> => {
    const { rows } = await client.query<{ id: number; email: string }>(
      "SELECT id, email FROM users WHERE id = $1 FOR UPDATE",
      [id],
    );
    const target = rows[0];
    if (!target) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
    await client.query(
      `UPDATE users SET password_hash = $2, must_change_password = true,
         failed_attempts = 0, locked_until = NULL WHERE id = $1`,
      [id, hash],
    );
    await client.query("DELETE FROM sessions WHERE user_id = $1", [id]);
    await recordAudit(
      client,
      {
        actor: actorFromUser(actor),
        action: "password_changed",
        objectType: "user",
        objectId: id,
        objectLabel: target.email,
        changes: [],
      },
      now,
    );
    return { ok: true };
  }, "resetPassword").catch(auditFehler);
}

/** Deaktiviertes Konto wieder aktivieren (REQ-008); Rolle, Passwort und Pflicht bleiben. */
export async function reactivateUser(
  actor: SessionUser,
  userId: unknown,
  now: Date = new Date(),
): Promise<Result> {
  requireAdmin(actor);
  const id = parseUserId(userId);
  if (id === null) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
  return withTransaction(async (client): Promise<Result> => {
    const { rows } = await client.query<{ id: number; email: string; active: boolean }>(
      "SELECT id, email, active FROM users WHERE id = $1 FOR UPDATE",
      [id],
    );
    const target = rows[0];
    if (!target) return { ok: false, fehler: MELDUNG.benutzerNichtGefunden };
    if (target.active) return { ok: true };
    await client.query("UPDATE users SET active = true WHERE id = $1", [id]);
    await recordChange(
      client,
      {
        actor: actorFromUser(actor),
        object: { type: "user", id },
        objectLabel: target.email,
        before: { Status: "deaktiviert" },
        after: { Status: "aktiv" },
      },
      now,
    );
    return { ok: true };
  }, "reactivateUser").catch(auditFehler);
}

type OwnPasswordRow = { password_hash: string; failed_attempts: number; locked_until: Date | null };

/**
 * Eigenes Passwort ändern (REQ-007). Ein falsches aktuelles Passwort zählt als Fehlversuch
 * gemeinsam mit der Anmeldung (dieselbe Sperrlogik und dieselben Spalten). Nach dem Wechsel
 * enden alle anderen Sitzungen; die zu `sessionToken` bleibt.
 */
export async function changeOwnPassword(
  user: SessionUser,
  sessionToken: string | undefined,
  input: { current: unknown; next: unknown },
  now: Date = new Date(),
): Promise<Result> {
  if (!authorize(user, ROLLEN_ALLE).ok) throw new ForbiddenError();
  const { current, next } = input;
  if (typeof current !== "string" || current === "") {
    return { ok: false, fehler: MELDUNG.aktuellesPasswortFehlt };
  }
  if (typeof next !== "string" || !isPasswordLongEnough(next)) {
    return { ok: false, fehler: MELDUNG.passwortZuKurz };
  }
  if (next === current) return { ok: false, fehler: MELDUNG.passwortGleich };
  return withTransaction(async (client): Promise<Result> => {
    const { rows } = await client.query<OwnPasswordRow>(
      `SELECT password_hash, failed_attempts, locked_until FROM users
       WHERE id = $1 AND active AND NOT must_change_password FOR UPDATE`,
      [user.id],
    );
    const row = rows[0];
    if (!row) throw new ForbiddenError();
    if (row.locked_until !== null && now < row.locked_until) {
      return { ok: false, fehler: MELDUNG.passwortwechselGesperrt };
    }
    const correct = await verifyPassword(current, row.password_hash);
    const decision = evaluateAttempt(
      { failedAttempts: row.failed_attempts, lockedUntil: row.locked_until },
      correct,
      now,
    );
    if (!decision.allowed) {
      await client.query("UPDATE users SET failed_attempts = $2, locked_until = $3 WHERE id = $1", [
        user.id,
        decision.next.failedAttempts,
        decision.next.lockedUntil,
      ]);
      if (decision.next.lockedUntil !== null) {
        await recordAudit(
          client,
          {
            actor: actorFromUser(user),
            action: "account_locked",
            objectType: "login",
            objectId: null,
            objectLabel: null,
            changes: [],
          },
          now,
        );
        return { ok: false, fehler: MELDUNG.passwortwechselGesperrt };
      }
      return { ok: false, fehler: MELDUNG.aktuellesPasswortFalsch };
    }
    const hash = await hashPassword(next);
    await client.query(
      "UPDATE users SET password_hash = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1",
      [user.id, hash],
    );
    await endOtherSessions(client, user.id, sessionToken);
    await recordAudit(
      client,
      {
        actor: actorFromUser(user),
        action: "password_changed",
        objectType: "user",
        objectId: user.id,
        objectLabel: user.email,
        changes: [],
      },
      now,
    );
    return { ok: true };
  }, "changeOwnPassword").catch(auditFehler);
}
