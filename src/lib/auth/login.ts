import { withTransaction, query } from "../db/pool";
import { evaluateAttempt } from "./lockout";
import { verifyDummy, verifyPassword } from "./password";
import { SITZUNG_INAKTIV_MS, createSession } from "./session";
import { normalizeEmail } from "./validation";

export type LoginResult = { ok: true; token: string; mustChangePassword: boolean } | { ok: false };

type KnownUser = { id: number; password_hash: string; active: boolean };
type LockRow = {
  failed_attempts: number;
  locked_until: Date | null;
  active: boolean;
  must_change_password: boolean;
};

/**
 * Anmeldung mit E-Mail und Passwort. Alle Fehlschläge (unbekannte E-Mail, falsches Passwort,
 * deaktiviert, gesperrt) liefern dasselbe Ergebnis. Wirft DatabaseUnavailableError, wenn die
 * Datenbank nicht erreichbar ist. Protokolliert nie Passwort oder Token.
 */
export async function login(email: string, password: string, now: Date): Promise<LoginResult> {
  if (typeof email !== "string" || typeof password !== "string") return { ok: false };
  const normalized = normalizeEmail(email);
  if (normalized === "" || password === "") return { ok: false };

  const { rows } = await query<KnownUser>(
    "SELECT id, password_hash, active FROM users WHERE email = $1",
    [normalized],
    "login/lookup",
  );
  const user = rows[0];
  // Immer genau eine scrypt-Prüfung, damit die Antwortzeit nicht verrät, ob das Konto existiert.
  const passwordCorrect = user
    ? await verifyPassword(password, user.password_hash)
    : await verifyDummy(password);
  if (!user || !user.active) return { ok: false };

  return withTransaction(async (client): Promise<LoginResult> => {
    const locked = await client.query<LockRow>(
      `SELECT failed_attempts, locked_until, active, must_change_password
       FROM users WHERE id = $1 FOR UPDATE`,
      [user.id],
    );
    const row = locked.rows[0];
    if (!row || !row.active) return { ok: false };

    const decision = evaluateAttempt(
      { failedAttempts: row.failed_attempts, lockedUntil: row.locked_until },
      passwordCorrect,
      now,
    );
    await client.query("UPDATE users SET failed_attempts = $2, locked_until = $3 WHERE id = $1", [
      user.id,
      decision.next.failedAttempts,
      decision.next.lockedUntil,
    ]);
    if (!decision.allowed) return { ok: false };

    await client.query("DELETE FROM sessions WHERE user_id = $1 AND last_activity <= $2", [
      user.id,
      new Date(now.getTime() - SITZUNG_INAKTIV_MS),
    ]);
    const token = await createSession(client, user.id, now);
    return { ok: true, token, mustChangePassword: row.must_change_password };
  }, "login");
}
