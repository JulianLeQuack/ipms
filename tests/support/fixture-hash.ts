import { randomBytes, scryptSync } from "node:crypto";

// Passwort-Hash im Format aus ADR 0003, unabhängig von src/ erzeugt (Testdaten):
// scrypt$<N>$<r>$<p>$<salt-b64>$<hash-b64>, N=2^15, r=8, p=1, 64 Byte Schlüssel, 16 Byte Salt.
// Dient auch als Vertragsprüfung: die Anwendung muss dieses Format lesen können.
const cache = new Map<string, string>();

export function fixtureHash(password: string): string {
  const cached = cache.get(password);
  if (cached) return cached;
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const stored = `scrypt$32768$8$1$${salt.toString("base64")}$${key.toString("base64")}`;
  cache.set(password, stored);
  return stored;
}
