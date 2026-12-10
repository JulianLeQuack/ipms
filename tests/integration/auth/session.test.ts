import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  SITZUNG_INAKTIV_MS,
  createSession,
  endSession,
  resolveSession,
} from "../../../src/lib/auth/session";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const HOUR = 60 * 60_000;
const MINUTE = 60_000;
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);

async function newSession(userId: number, now: Date = T0): Promise<string> {
  const client = await db.pool.connect();
  try {
    return await createSession(client, userId, now);
  } finally {
    client.release();
  }
}

async function lastActivity(token: string): Promise<Date | undefined> {
  const hash = createHash("sha256").update(Buffer.from(token, "base64url")).digest();
  const { rows } = await db.pool.query("SELECT last_activity FROM sessions WHERE token_hash = $1", [
    hash,
  ]);
  return rows[0]?.last_activity;
}

describe("Sitzungen", () => {
  it("REQ-001: [6] Konstante SITZUNG_INAKTIV_MS ist 8 Stunden", () => {
    expect(SITZUNG_INAKTIV_MS).toBe(8 * HOUR);
  });

  it("REQ-001: [1] createSession liefert einen 43 Zeichen langen Token und speichert nur den Hash", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await lastActivity(token)).toEqual(T0);
    const { rows } = await db.pool.query("SELECT token_hash FROM sessions");
    expect(rows).toHaveLength(1);
    expect(
      rows[0].token_hash.equals(
        createHash("sha256").update(Buffer.from(token, "base64url")).digest(),
      ),
    ).toBe(true);
  });

  it("REQ-001: [5] endSession löscht die Zeile, danach liefert resolveSession null", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    expect(await resolveSession(token, at(MINUTE))).not.toBeNull();
    await endSession(token);
    expect(await db.sessionCount()).toBe(0);
    expect(await resolveSession(token, at(2 * MINUTE))).toBeNull();
  });

  it("REQ-001: [5] endSession ist idempotent und verträgt fehlende oder ungültige Token", async () => {
    const user = await db.insertUser();
    const other = await newSession(user.id);
    await expect(endSession(undefined)).resolves.toBeUndefined();
    await expect(endSession("kein-gueltiger-token")).resolves.toBeUndefined();
    await expect(endSession("A".repeat(43))).resolves.toBeUndefined();
    const token = await newSession(user.id);
    await endSession(token);
    await expect(endSession(token)).resolves.toBeUndefined();
    // die andere Sitzung bleibt
    expect(await resolveSession(other, at(MINUTE))).not.toBeNull();
  });

  it("REQ-001: [6] resolveSession liefert den Benutzer und setzt last_activity neu", async () => {
    const user = await db.insertUser({ role: "bearbeiter", mustChangePassword: true });
    const token = await newSession(user.id);
    const now = at(7 * HOUR + 59 * MINUTE);
    const resolved = await resolveSession(token, now);
    expect(resolved).toEqual({
      id: user.id,
      email: user.email,
      role: "bearbeiter",
      mustChangePassword: true,
    });
    expect(await lastActivity(token)).toEqual(now);
  });

  it("REQ-001: [6] eine Folge von Aufrufen im Abstand unter 8 Stunden erhält die Sitzung beliebig lange", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    let now = T0;
    for (let i = 0; i < 6; i++) {
      now = new Date(now.getTime() + 7 * HOUR + 59 * MINUTE);
      const resolved = await resolveSession(token, now);
      expect(resolved?.id, `Aufruf ${i + 1} nach ${(i + 1) * 7.98} h`).toBe(user.id);
    }
    // insgesamt weit über 8 Stunden seit der Anmeldung
    expect(now.getTime() - T0.getTime()).toBeGreaterThan(40 * HOUR);
  });

  it("REQ-001: [7] nach genau 8 Stunden ohne Aktivität liefert resolveSession null und löscht die Zeile", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    expect(await resolveSession(token, at(8 * HOUR))).toBeNull();
    expect(await db.sessionCount()).toBe(0);
    // auch später bleibt sie weg
    expect(await resolveSession(token, at(8 * HOUR + MINUTE))).toBeNull();
  });

  it("REQ-001: [7] eine Millisekunde vor der Grenze lebt die Sitzung noch, nach einer Aktivität beginnt die Frist neu", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    expect(await resolveSession(token, at(8 * HOUR - 1))).not.toBeNull();
    // Frist läuft ab dem letzten Aufruf: 8 h nach diesem Aufruf ist Schluss
    expect(await resolveSession(token, at(8 * HOUR - 1 + 8 * HOUR))).toBeNull();
  });

  it("REQ-004: [5] Sitzung eines deaktivierten Benutzers wird nicht aufgelöst und gelöscht", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    await db.pool.query("UPDATE users SET active = false WHERE id = $1", [user.id]);
    expect(await resolveSession(token, at(MINUTE))).toBeNull();
    expect(await db.sessionCount()).toBe(0);
  });

  it("REQ-002: [1] fehlender, manipulierter, schlecht geformter oder unbekannter Token liefert null", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    const flipped = (token[0] === "A" ? "B" : "A") + token.slice(1);
    for (const bad of [
      undefined,
      "",
      "abc",
      flipped,
      token.slice(0, 42),
      `${token}A`,
      "A".repeat(43),
      `${token.slice(0, 42)}+`,
    ]) {
      expect(await resolveSession(bad, at(MINUTE)), String(bad)).toBeNull();
    }
    // die echte Sitzung ist unberührt
    expect(await resolveSession(token, at(2 * MINUTE))).not.toBeNull();
  });

  it("REQ-002: [1] ein manipulierter oder unbekannter Token ändert keine Sitzung", async () => {
    const user = await db.insertUser();
    const token = await newSession(user.id);
    const before = await lastActivity(token);
    await resolveSession("B".repeat(43), at(HOUR));
    expect(await lastActivity(token)).toEqual(before);
  });
});
