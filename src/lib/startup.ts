import path from "node:path";
import pg from "pg";
import { MELDUNG_AUDIT } from "./audit/messages";
import { AuditWriteError, SYSTEM_ACTOR, recordChange } from "./audit/record";
import { ROLLEN_TITEL } from "./auth/roles";
import { hashPassword, warmUpDummyHash } from "./auth/password";
import { isPasswordLongEnough, isValidEmail, normalizeEmail } from "./auth/validation";
import { migrate } from "./db/migrate";
import { redactSecrets } from "./db/pool";

type Env = Record<string, string | undefined>;

const PREFIX = "Start abgebrochen: ";
// Feste Konstante für pg_advisory_xact_lock: Migrationen und erster Admin (REQ-005, 8).
const STARTUP_LOCK_ID = 727274;

export class StartupError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StartupError";
  }
}

export type AdminConfig = { email: string; password: string };

/** Nur im Node.js-Server und nicht während `next build` (kein Datenbankzugriff beim Bauen). */
export function shouldRunStartup(env: Env): boolean {
  return env.NEXT_RUNTIME === "nodejs" && env.NEXT_PHASE !== "phase-production-build";
}

/** Liest und prüft die Konfiguration des ersten Admins. Meldungen enthalten keine Werte. */
export function readAdminConfig(
  env: Env,
): { ok: true; config: AdminConfig } | { ok: false; fehler: string[] } {
  const fehler: string[] = [];
  const email = env.IPMS_ADMIN_EMAIL?.trim() ?? "";
  const password = env.IPMS_ADMIN_PASSWORD ?? "";
  if (email === "") fehler.push("IPMS_ADMIN_EMAIL ist nicht gesetzt.");
  else if (!isValidEmail(email)) fehler.push("IPMS_ADMIN_EMAIL ist keine gültige E-Mail-Adresse.");
  if (password === "") fehler.push("IPMS_ADMIN_PASSWORD (Startpasswort) ist nicht gesetzt.");
  else if (!isPasswordLongEnough(password)) {
    fehler.push("IPMS_ADMIN_PASSWORD (Startpasswort) ist kürzer als 12 Zeichen.");
  }
  if (fehler.length > 0) return { ok: false, fehler };
  return { ok: true, config: { email: normalizeEmail(email), password } };
}

/** Text einer Ursache ohne Zugangsdaten (URL-Passwort, Startpasswort). */
function safeReason(error: unknown, env: Env): string {
  let text = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: unknown } | null)?.code;
  if (text === "" && typeof code === "string") text = code;
  text = redactSecrets(text);
  for (const secret of [env.IPMS_ADMIN_PASSWORD]) {
    if (secret) text = text.split(secret).join("***");
  }
  return text;
}

/**
 * Start: Migrationen und erster Admin in einer Transaktion unter Advisory Lock.
 * Wirft StartupError (Meldung ohne Passwörter); der Aufrufer bricht den Prozess ab.
 */
export async function startup(
  env: Env,
  opts?: { migrationsDir?: string; now?: Date },
): Promise<void> {
  warmUpDummyHash();
  const now = opts?.now ?? new Date();
  const url = env.DATABASE_URL;
  if (!url) throw new StartupError(`${PREFIX}DATABASE_URL ist nicht gesetzt.`);
  if (env.IPMS_COOKIE_SECURE === "false") {
    console.warn(
      "Warnung: IPMS_COOKIE_SECURE=false, das Sitzungs-Cookie wird ohne Secure-Attribut gesendet. Nur für lokalen Betrieb über HTTP verwenden.",
    );
  }

  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  // Ohne Listener beendet ein Verbindungsabbruch den Prozess ohne Meldung.
  client.on("error", (error) => {
    console.error(
      `Start: Datenbankverbindung gestört (${(error as { code?: string }).code ?? "unbekannt"}).`,
    );
  });
  try {
    await client.connect();
  } catch (error) {
    throw new StartupError(
      `${PREFIX}Die Datenbank ist nicht erreichbar (${safeReason(error, env)}).`,
      { cause: error },
    );
  }
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [STARTUP_LOCK_ID]);
    await migrate(client, opts?.migrationsDir ?? path.resolve("db/migrations"));
    const existing = await client.query("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1");
    if (existing.rowCount === 0) await createFirstAdmin(client, env, now);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (error instanceof StartupError) throw error;
    throw new StartupError(`${PREFIX}${safeReason(error, env)}`, { cause: error });
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function createFirstAdmin(client: pg.Client, env: Env, now: Date): Promise<void> {
  const config = readAdminConfig(env);
  if (!config.ok) throw new StartupError(`${PREFIX}${config.fehler.join(" ")}`);
  const hash = await hashPassword(config.config.password);
  try {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO users (email, password_hash, role, active, must_change_password)
       VALUES ($1, $2, 'admin', true, true) RETURNING id`,
      [config.config.email, hash],
    );
    await recordChange(
      client,
      {
        actor: SYSTEM_ACTOR,
        object: { type: "user", id: (rows[0] as { id: number }).id },
        objectLabel: config.config.email,
        before: null,
        after: {
          "E-Mail": config.config.email,
          Rolle: ROLLEN_TITEL.admin,
          Status: "aktiv",
        },
      },
      now,
    );
  } catch (error) {
    if (error instanceof AuditWriteError) {
      throw new StartupError(`${PREFIX}${MELDUNG_AUDIT.startAbbruch}`);
    }
    if ((error as { code?: string }).code === "23505") {
      throw new StartupError(
        `${PREFIX}IPMS_ADMIN_EMAIL ist bereits einem anderen Benutzer zugeordnet.`,
      );
    }
    throw error;
  }
}
