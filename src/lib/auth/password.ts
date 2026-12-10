import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

// scrypt nach ADR 0003: N = 2^15, r = 8, p = 1, 64 Byte Schlüssel, 16 Byte Salt.
const N = 32768;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const MAXMEM = 64 * 1024 * 1024;

function derive(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** Format: scrypt$<N>$<r>$<p>$<salt-b64>$<hash-b64> (Standard-Base64). */
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(pw, salt, KEY_LENGTH, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

type Parsed = { n: number; r: number; p: number; salt: Buffer; key: Buffer };

function parseStored(stored: string): Parsed | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [n, r, p] = [parts[1], parts[2], parts[3]].map((s) =>
    s !== undefined && /^[1-9][0-9]{0,9}$/.test(s) ? Number(s) : NaN,
  ) as [number, number, number];
  const salt = Buffer.from(parts[4] ?? "", "base64");
  const key = Buffer.from(parts[5] ?? "", "base64");
  if (![n, r, p].every(Number.isSafeInteger) || salt.length === 0 || key.length === 0) return null;
  // Schutz vor übergroßen Parametern aus manipulierten Datensätzen
  if (n > 1 << 20 || r > 32 || p > 16) return null;
  return { n, r, p, salt, key };
}

/** Unbekanntes oder ungültiges Format ergibt false; das Passwort wird nie protokolliert. */
export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const parsed = parseStored(stored);
  if (!parsed) {
    console.error("Passwortprüfung: gespeicherter Hash hat ein unbekanntes Format.");
    return false;
  }
  try {
    const key = await derive(pw, parsed.salt, parsed.key.length, {
      N: parsed.n,
      r: parsed.r,
      p: parsed.p,
      maxmem: Math.max(MAXMEM, 256 * parsed.n * parsed.r),
    });
    return key.length === parsed.key.length && timingSafeEqual(key, parsed.key);
  } catch (error) {
    console.error(
      `Passwortprüfung: scrypt fehlgeschlagen (${(error as { code?: string }).code ?? "unbekannt"}).`,
    );
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/** Erzeugt den Dummy-Hash vorab, damit auch die erste Anmeldung mit unbekannter E-Mail gleich lange dauert. */
export function warmUpDummyHash(): void {
  dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
  dummyHash.catch(() => undefined);
}

/** Prüft gegen einen Dummy-Hash mit denselben Parametern (gleiche Antwortzeit); immer false. */
export async function verifyDummy(pw: string): Promise<false> {
  dummyHash ??= hashPassword(randomBytes(16).toString("hex"));
  await verifyPassword(pw, await dummyHash);
  return false;
}
