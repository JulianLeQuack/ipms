import pg from "pg";

/** Datenbank nicht erreichbar oder Verbindung abgebrochen (REQ-001, 8). Nie als Ergebnis werten. */
export class DatabaseUnavailableError extends Error {
  readonly operation: string;
  constructor(operation: string, cause: unknown) {
    super(`Datenbank nicht erreichbar (${operation}).`, { cause });
    this.name = "DatabaseUnavailableError";
    this.operation = operation;
  }
}

const UNAVAILABLE_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "EPIPE",
  "55000", // Datenbank nimmt keine Verbindungen an (ALLOW_CONNECTIONS false)
]);
const UNAVAILABLE_MESSAGES = [
  "timeout exceeded when trying to connect",
  "Connection terminated",
  "Client has encountered a connection error",
];

type ErrorLike = { code?: unknown; message?: unknown; errors?: unknown };

function errorCode(error: unknown): string | undefined {
  const e = error as ErrorLike | null;
  if (typeof e?.code === "string") return e.code;
  // AggregateError (z. B. localhost mit IPv4 und IPv6): Code der ersten Ursache
  if (Array.isArray(e?.errors)) {
    for (const inner of e.errors) {
      const code = errorCode(inner);
      if (code) return code;
    }
  }
  return undefined;
}

/** Entfernt Passwortteile aus Verbindungs-URLs in Texten. */
export function redactSecrets(text: string): string {
  return text.replace(/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]*):[^\s@/]*@/gi, "$1:***@");
}

function isUnavailable(error: unknown): boolean {
  const code = errorCode(error);
  if (code) {
    if (UNAVAILABLE_CODES.has(code) || code.startsWith("08") || code.startsWith("57P")) return true;
  }
  const message = (error as ErrorLike | null)?.message;
  return typeof message === "string" && UNAVAILABLE_MESSAGES.some((m) => message.includes(m));
}

/**
 * Übersetzt einen Fehler aus `pg`: Verbindungsfehler und Abbrüche werden zu
 * DatabaseUnavailableError (mit bereinigter Ursache, ohne Zugangsdaten), alles andere bleibt
 * unverändert. Protokolliert wird nur Operation und Fehlercode.
 */
export function classifyDatabaseError(error: unknown, operation: string): unknown {
  if (error instanceof DatabaseUnavailableError) return error;
  if (!isUnavailable(error)) return error;
  const code = errorCode(error);
  const message = (error as ErrorLike | null)?.message;
  const cause = new Error(
    redactSecrets(typeof message === "string" ? message : "Verbindungsfehler"),
  );
  cause.name = "DatabaseConnectionError";
  if (code) (cause as Error & { code?: string }).code = code;
  console.error(`Datenbank nicht erreichbar: Operation ${operation}, Fehlercode ${code ?? "-"}.`);
  return new DatabaseUnavailableError(operation, cause);
}

let pool: pg.Pool | undefined;

/** Ein Pool pro Prozess, lazy aus DATABASE_URL (ADR 0002). */
export function getPool(): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      connectionTimeoutMillis: 5_000,
    });
    // Ein Abbruch einer ruhenden Verbindung darf den Prozess nicht beenden.
    pool.on("error", (error) => {
      console.error(
        `Datenbank: Fehler an ruhender Verbindung, Fehlercode ${errorCode(error) ?? "-"}.`,
      );
    });
  }
  return pool;
}

/**
 * Führt `fn` in einer Transaktion aus (BEGIN/COMMIT/ROLLBACK) und gibt die Verbindung sicher
 * frei. Verbindungsfehler werden als DatabaseUnavailableError weitergegeben.
 */
export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>,
  operation = "transaction",
): Promise<T> {
  let client: pg.PoolClient;
  try {
    client = await getPool().connect();
  } catch (error) {
    throw classifyDatabaseError(error, `${operation}/connect`);
  }
  // Ohne Listener beendet ein Abbruch mitten in der Transaktion den Prozess.
  const onError = (error: Error) => {
    console.error(
      `Datenbank: Verbindung während ${operation} abgebrochen, Fehlercode ${errorCode(error) ?? "-"}.`,
    );
  };
  client.on("error", onError);
  let broken = false;
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      broken = true; // Verbindung unbrauchbar: nicht in den Pool zurückgeben
    }
    throw classifyDatabaseError(error, operation);
  } finally {
    client.off("error", onError);
    client.release(broken);
  }
}

/** Einzelne Abfrage ohne Transaktion, mit derselben Fehlerklassifizierung. */
export async function query<R extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  values: unknown[],
  operation: string,
): Promise<pg.QueryResult<R>> {
  try {
    return await getPool().query<R>(text, values);
  } catch (error) {
    throw classifyDatabaseError(error, operation);
  }
}
