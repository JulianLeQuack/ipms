import { actorFromUser, loginAttemptLabel, recordAudit, type AuditActor } from "../audit/record";
import { withTransaction, query } from "../db/pool";
import { evaluateAttempt } from "./lockout";
import { verifyDummy, verifyPassword } from "./password";
import { SITZUNG_HOECHSTDAUER_MS, SITZUNG_INAKTIV_MS, createSession } from "./session";
import { normalizeEmail } from "./validation";

export type LoginResult = { ok: true; token: string; mustChangePassword: boolean } | { ok: false };

type KnownUser = { id: number; email: string; password_hash: string; active: boolean };
type LockRow = {
  password_hash: string;
  failed_attempts: number;
  locked_until: Date | null;
  active: boolean;
  must_change_password: boolean;
};

const LOGIN_OBJEKT = {
  objectType: "login",
  objectId: null,
  objectLabel: null,
  changes: [],
} as const;

/**
 * Anmeldung mit E-Mail und Passwort. Alle Fehlschläge (unbekannte E-Mail, falsches Passwort,
 * deaktiviert, gesperrt) liefern dasselbe Ergebnis. Jeder Versuch schreibt in derselben
 * Transaktion einen Protokolleintrag (REQ-013, REQ-103); ein Fehler dabei rollt alles zurück
 * (AuditWriteError bzw. DatabaseUnavailableError). Protokolliert nie Passwort oder Token.
 */
export async function login(email: unknown, password: unknown, now: Date): Promise<LoginResult> {
  const emailText = typeof email === "string" ? email : "";
  const passwordText = typeof password === "string" ? password : "";
  const normalized = normalizeEmail(emailText);
  const label = loginAttemptLabel(emailText);
  const failedActor = (id: number | null): AuditActor => ({ id, label });

  if (normalized === "" || passwordText === "") {
    // Keine Kontoabfrage, aber dieselbe Rechenzeit wie bei den übrigen Fehlschlägen.
    await verifyDummy(passwordText);
    await withTransaction(
      (client) =>
        recordAudit(
          client,
          { actor: failedActor(null), action: "login_failed", ...LOGIN_OBJEKT },
          now,
        ),
      "login/audit",
    );
    return { ok: false };
  }

  const { rows } = await query<KnownUser>(
    "SELECT id, email, password_hash, active FROM users WHERE email = $1",
    [normalized],
    "login/lookup",
  );
  const user = rows[0];
  // Immer genau eine scrypt-Prüfung, damit die Antwortzeit nicht verrät, ob das Konto existiert.
  const passwordCorrect = user
    ? await verifyPassword(passwordText, user.password_hash)
    : await verifyDummy(passwordText);
  if (!user || !user.active) {
    await withTransaction(
      (client) =>
        recordAudit(
          client,
          { actor: failedActor(user?.id ?? null), action: "login_failed", ...LOGIN_OBJEKT },
          now,
        ),
      "login/audit",
    );
    return { ok: false };
  }
  const account = actorFromUser(user);

  return withTransaction(async (client): Promise<LoginResult> => {
    const locked = await client.query<LockRow>(
      `SELECT password_hash, failed_attempts, locked_until, active, must_change_password
       FROM users WHERE id = $1 FOR UPDATE`,
      [user.id],
    );
    const row = locked.rows[0];
    // Hash seit der scrypt-Prüfung geändert (Zurücksetzen oder eigener Wechsel, REQ-006, 14;
    // REQ-007, 17): ablehnen, ohne als Fehlversuch zu zählen.
    if (!row || !row.active || row.password_hash !== user.password_hash) {
      await recordAudit(
        client,
        { actor: failedActor(user.id), action: "login_failed", ...LOGIN_OBJEKT },
        now,
      );
      return { ok: false };
    }

    const wasLocked = row.locked_until !== null && now < row.locked_until;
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
    if (!decision.allowed) {
      await recordAudit(
        client,
        { actor: failedActor(user.id), action: "login_failed", ...LOGIN_OBJEKT },
        now,
      );
      if (!wasLocked && decision.next.lockedUntil !== null) {
        await recordAudit(
          client,
          { actor: account, action: "account_locked", ...LOGIN_OBJEKT },
          now,
        );
      }
      return { ok: false };
    }

    await client.query(
      "DELETE FROM sessions WHERE user_id = $1 AND (last_activity <= $2 OR created_at <= $3)",
      [
        user.id,
        new Date(now.getTime() - SITZUNG_INAKTIV_MS),
        new Date(now.getTime() - SITZUNG_HOECHSTDAUER_MS),
      ],
    );
    const token = await createSession(client, user.id, now);
    await recordAudit(client, { actor: account, action: "login_succeeded", ...LOGIN_OBJEKT }, now);
    return { ok: true, token, mustChangePassword: row.must_change_password };
  }, "login");
}
