import type { PoolClient } from "pg";
import { withTransaction } from "../db/pool";
import { MELDUNG } from "./messages";
import { hashPassword, verifyPassword } from "./password";
import { ForbiddenError, ROLLEN_ADMIN, authorize, type Role, type SessionUser } from "./roles";
import { isPasswordLongEnough, isValidEmail, normalizeEmail, parseRole } from "./validation";

export type UserRow = { id: number; email: string; role: Role; active: boolean };
export type Result = { ok: true } | { ok: false; fehler: string };

const MAX_ID = 2_147_483_647; // integer-Spalte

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
    await withTransaction(
      (client) =>
        client.query(
          `INSERT INTO users (email, password_hash, role, active, must_change_password)
           VALUES ($1, $2, $3, true, true)`,
          [email, hash, role],
        ),
      "createUser",
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return { ok: false, fehler: MELDUNG.emailVergeben };
    }
    throw error;
  }
  return { ok: true };
}

type Target = { id: number; role: Role; active: boolean };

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
    "SELECT id, role, active FROM users WHERE id = $1 FOR UPDATE",
    [userId],
  );
  return { activeAdmins: admins.rowCount ?? 0, target: rows[0] };
}

export async function changeRole(
  actor: SessionUser,
  userId: unknown,
  role: unknown,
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
    await client.query("UPDATE users SET role = $2 WHERE id = $1", [id, newRole]);
    return { ok: true };
  }, "changeRole");
}

export async function deactivateUser(actor: SessionUser, userId: unknown): Promise<Result> {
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
    return { ok: true };
  }, "deactivateUser");
}

/**
 * Pflicht-Passwortwechsel (REQ-005). Der Zustand wird unter Zeilensperre aus der Datenbank
 * gelesen, nicht aus `user`; so ändern zwei gleichzeitige Absendungen höchstens einmal.
 */
export async function changeInitialPassword(
  user: SessionUser,
  newPassword: unknown,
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
    await client.query(
      "UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1 AND must_change_password",
      [user.id, hash],
    );
    return { ok: true };
  }, "changeInitialPassword");
}
