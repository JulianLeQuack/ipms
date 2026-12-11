import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { listAuditEntries, readObjectHistory } from "../../../src/lib/audit/read";
import { actorFromUser, recordChange, type AuditRecord } from "../../../src/lib/audit/record";
import { login } from "../../../src/lib/auth/login";
import { changeInitialPassword, createUser } from "../../../src/lib/auth/users";
import { withTransaction } from "../../../src/lib/db/pool";
import { setupBeispiel } from "../../support/audit-beispiel";
import { setupTestDb, type AuditRow } from "../../support/db";

// Eigenschaften A1 (DB-Teil), A2, A3, A5, A6, A7 (DB-Teil), A8, A9 (design.md "Test-Eigenschaften").
const db = setupTestDb();
const bsp = setupBeispiel(db);

const KEIN_FILTER = { benutzerId: null, objektTyp: null, von: null, bis: null };
const T0 = new Date("2026-03-10T09:00:00.000Z");
const RUNS = 12;

async function adminActor() {
  return db.asActor(await db.insertUser({ role: "admin" }));
}

// --- Referenzmodell der deutschen Zeit (A3) ---------------------------------------------------

function lastSundayUtc(year: number, month: number, hourUtc: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0));
  const day = lastDay.getUTCDate() - lastDay.getUTCDay();
  return Date.UTC(year, month, day, hourUtc);
}

function berlinOffsetHours(t: number): number {
  const year = new Date(t).getUTCFullYear();
  return t >= lastSundayUtc(year, 2, 1) && t < lastSundayUtc(year, 9, 1) ? 2 : 1;
}

const p2 = (n: number) => String(n).padStart(2, "0");

function berlinParts(t: number) {
  const d = new Date(t + berlinOffsetHours(t) * 3_600_000);
  return {
    iso: `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`,
    text:
      `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ` +
      `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`,
  };
}

describe("Eigenschaften mit echter Datenbank", () => {
  it("REQ-010: [3, 5] recordChange mit before = null speichert alle Felder nur mit neu, mit after = null alle nur mit alt (A1)", async () => {
    const field = fc.constantFrom("A", "B", "C", "D");
    const value = fc.option(fc.constantFrom("x", "y", ""), { nil: null });
    await fc.assert(
      fc.asyncProperty(
        fc.dictionary(field, value, { minKeys: 1 }) as fc.Arbitrary<AuditRecord>,
        fc.boolean(),
        async (fields, created) => {
          await bsp.reset();
          const actor = db.asActor(await db.insertUser());
          await withTransaction(
            (client) =>
              recordChange(
                client,
                {
                  actor: actorFromUser(actor),
                  object: { type: "beispiel", id: 1 },
                  objectLabel: "x",
                  before: created ? null : fields,
                  after: created ? fields : null,
                },
                T0,
              ),
            "test",
          );
          const [e] = await db.auditEntries();
          expect(e?.action).toBe(created ? "created" : "deleted");
          expect(e?.changes).toEqual(
            Object.entries(fields).map(([feld, v]) =>
              created ? { feld, neu: v } : { feld, alt: v },
            ),
          );
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("REQ-010: [1, 7, 8] gleichzeitige, abgelehnte und wirkungslose Änderungen: Einträge entsprechen genau den tatsächlichen Änderungen, alte Werte ketten sich (A2)", async () => {
    const op = fc.oneof(
      fc.record({ kind: fc.constant("menge" as const), v: fc.integer({ min: 0, max: 3 }) }),
      fc.record({ kind: fc.constant("notiz" as const), v: fc.constantFrom("a", "b", null) }),
      fc.constant({ kind: "ablehnen" as const }),
    );
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.array(op, { minLength: 1, maxLength: 5 }), { minLength: 2, maxLength: 4 }),
        async (workers) => {
          await bsp.reset();
          const users: ReturnType<typeof db.asActor>[] = [];
          for (let i = 0; i < workers.length; i++) users.push(db.asActor(await db.insertUser()));
          const created = await bsp.anlegen(
            users[0] as (typeof users)[0],
            { name: "N", menge: 0 },
            T0,
          );
          if (!created.ok) throw new Error("Anlegen erwartet");
          const id = created.id;
          const results = await Promise.all(
            workers.map(async (ops, w) => {
              const out = [];
              for (const o of ops) {
                const actor = users[w] as (typeof users)[0];
                out.push(
                  o.kind === "menge"
                    ? await bsp.aendern(actor, id, { menge: o.v }, T0)
                    : o.kind === "notiz"
                      ? await bsp.aendern(actor, id, { notiz: o.v }, T0)
                      : await bsp.aendern(actor, id, { name: "" }, T0),
                );
              }
              return out;
            }),
          );
          const flat = results.flat();
          const effective = flat.filter((r) => r.ok && r.geaendert).length;
          const updates = (await db.auditEntries()).filter((e) => e.action === "updated");
          expect(updates).toHaveLength(effective);
          const state: Record<string, string | null> = { Name: "N", Menge: "0", Notiz: null };
          for (const e of updates) {
            expect(e.changes.length).toBeGreaterThan(0);
            for (const c of e.changes) {
              expect(c.alt).toBe(state[c.feld]);
              expect(c.neu).not.toBe(c.alt);
              state[c.feld] = c.neu ?? null;
            }
          }
          const row = await bsp.get(id);
          expect(row).toMatchObject({ name: "N", menge: Number(state.Menge), notiz: state.Notiz });
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("REQ-012: [3], REQ-104: [2] zeitpunktText entspricht dem Referenzmodell (MEZ/MESZ) und hat die Form TT.MM.JJJJ HH:MM:SS (A3)", async () => {
    const anyTime = fc.date({
      min: new Date("1996-01-01T00:00:00Z"),
      max: new Date("2100-12-31T23:59:59Z"),
      noInvalidDate: true,
    });
    const nearSwitch = fc
      .tuple(
        fc.integer({ min: 1996, max: 2100 }),
        fc.constantFrom(2, 9),
        fc.integer({ min: -3, max: 3 }),
      )
      .map(([y, m, s]) => new Date(lastSundayUtc(y, m, 1) + s * 1000));
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.oneof(anyTime, nearSwitch), { minLength: 1, maxLength: 25 }),
        async (times) => {
          await bsp.reset();
          const adminAgain = await adminActor();
          const ids = new Map<string, number>();
          for (const t of times) {
            ids.set(await db.insertAuditEntry({ occurredAt: t, objectLabel: "t" }), t.getTime());
          }
          const result = await listAuditEntries(adminAgain, KEIN_FILTER, null);
          expect(result.ok).toBe(true);
          if (!result.ok) return;
          expect(result.seite.eintraege).toHaveLength(times.length);
          for (const e of result.seite.eintraege) {
            expect(e.zeitpunktText).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$/);
            expect(e.zeitpunktText).toBe(berlinParts(ids.get(e.id) as number).text);
          }
        },
      ),
      { numRuns: RUNS },
    );
  });

  it("REQ-012: [1, 9, 14, 15] Seiten ohne Doppelte und Lücken, auch bei neuen Einträgen zwischen den Abrufen, höchstens 50 je Seite (A5)", async () => {
    const ties = [
      "2026-02-01T10:00:00Z",
      "2026-02-01T10:00:01Z",
      "2026-02-02T10:00:00Z",
      "2026-02-03T10:00:00Z",
    ];
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom(...ties), { minLength: 0, maxLength: 130 }),
        fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 3 }),
        async (initial, neuePerPage) => {
          await bsp.reset();
          const admin = await adminActor();
          const known: string[] = [];
          for (const t of initial)
            known.push(await db.insertAuditEntry({ occurredAt: new Date(t) }));
          const seen: { id: string; zeitpunkt: Date }[] = [];
          let nach: string | null = null;
          for (let i = 0; i < 10; i++) {
            const result: Awaited<ReturnType<typeof listAuditEntries>> = await listAuditEntries(
              admin,
              KEIN_FILTER,
              nach,
            );
            if (!result.ok) throw new Error("Seite erwartet");
            expect(result.seite.eintraege.length).toBeLessThanOrEqual(50);
            seen.push(...result.seite.eintraege);
            if (i === 0 && result.seite.eintraege.length === 0) break;
            // neue Einträge zwischen den Abrufen: neuer, gleichzeitig mit Seitenrand, älter
            for (let k = 0; k < (neuePerPage[i] ?? 0); k++) {
              await db.insertAuditEntry({
                occurredAt: new Date(ties[(i + k) % ties.length] as string),
                objectLabel: "neu",
              });
            }
            if (result.seite.weiter === null) break;
            nach = result.seite.weiter;
          }
          const ids = seen.map((e) => e.id);
          expect(new Set(ids).size).toBe(ids.length);
          // Reihenfolge: absteigend nach (occurred_at, id)
          for (let i = 1; i < seen.length; i++) {
            const a = seen[i - 1] as (typeof seen)[0];
            const b = seen[i] as (typeof seen)[0];
            const cmp = a.zeitpunkt.getTime() - b.zeitpunkt.getTime();
            expect(cmp > 0 || (cmp === 0 && BigInt(a.id) > BigInt(b.id))).toBe(true);
          }
          // jeder beim Öffnen der ersten Seite vorhandene Eintrag genau einmal,
          // sofern kein neuer Eintrag die Listenposition verschiebt (Keyset: nie Lücken bei Altbestand)
          for (const id of known) expect(ids).toContain(id);
        },
      ),
      { numRuns: 10 },
    );
  });

  it("REQ-012: [4 bis 8], REQ-102: [10] jede Kombination der Filter entspricht einem Referenzfilter im Speicher (A6)", async () => {
    const times = [
      "2026-01-14T22:59:59Z",
      "2026-01-14T23:00:00Z",
      "2026-01-15T12:00:00Z",
      "2026-01-15T22:59:59Z",
      "2026-01-15T23:00:00Z",
      "2026-03-28T23:00:00Z",
      "2026-03-29T21:59:59Z",
      "2026-03-29T22:00:00Z",
      "2026-07-01T21:59:59Z",
      "2026-07-01T22:00:00Z",
    ];
    const days = ["2026-01-14", "2026-01-15", "2026-01-16", "2026-03-29", "2026-07-01"];
    const entry = fc.record({
      actor: fc.constantFrom(0, 1, null),
      failedFor: fc.constantFrom(0, 1, null), // Fehlversuch mit E-Mail ohne Konto
      type: fc.constantFrom("login", "user"),
      time: fc.constantFrom(...times),
    });
    await fc.assert(
      fc.asyncProperty(
        fc.array(entry, { maxLength: 25 }),
        fc.record({
          benutzer: fc.constantFrom(0, 1, null),
          typ: fc.constantFrom("login", "user", null),
          von: fc.constantFrom(...days, null),
          bis: fc.constantFrom(...days, null),
        }),
        async (entries, f) => {
          await bsp.reset();
          const admin = await adminActor();
          const users = [await db.insertUser(), await db.insertUser()];
          const rows: { id: string; e: (typeof entries)[0] }[] = [];
          for (const e of entries) {
            const failed = e.actor === null && e.failedFor !== null;
            const id = await db.insertAuditEntry({
              occurredAt: new Date(e.time),
              actorId: e.actor === null ? null : (users[e.actor] as (typeof users)[0]).id,
              actorLabel: failed
                ? (users[e.failedFor as number] as (typeof users)[0]).email
                : "andere@example.test",
              action: failed ? "login_failed" : "updated",
              objectType: e.type,
            });
            rows.push({ id, e });
          }
          const benutzer = f.benutzer === null ? null : (users[f.benutzer] as (typeof users)[0]);
          const expected = rows
            .filter(({ e }) => {
              const t = new Date(e.time).getTime();
              const day = berlinParts(t).iso;
              const failed = e.actor === null && e.failedFor !== null;
              const byUser =
                benutzer === null ||
                (e.actor !== null && (users[e.actor] as (typeof users)[0]).id === benutzer.id) ||
                (failed && (users[e.failedFor as number] as (typeof users)[0]).id === benutzer.id);
              return (
                byUser &&
                (f.typ === null || e.type === f.typ) &&
                (f.von === null || day >= f.von) &&
                (f.bis === null || day <= f.bis)
              );
            })
            .map((r) => r.id);
          const result = await listAuditEntries(
            admin,
            { benutzerId: benutzer?.id ?? null, objektTyp: f.typ, von: f.von, bis: f.bis },
            null,
          );
          expect(result.ok).toBe(true);
          if (!result.ok) return;
          expect(result.seite.eintraege.map((e) => e.id).sort()).toEqual([...expected].sort());
        },
      ),
      { numRuns: 25 },
    );
  });

  it("REQ-013: [5], REQ-102: [6], REQ-010: [9] kein Passwort, Startpasswort oder Hash in audit_log (A7, DB-Teil)", async () => {
    const pw = fc.stringMatching(/^[A-Za-z0-9]{14,24}$/).map((s) => `Pw!${s}`);
    await fc.assert(
      fc.asyncProperty(pw, pw, pw, pw, async (falsch, start, neuesPw, anmeldePw) => {
        fc.pre(new Set([falsch, start, neuesPw, anmeldePw]).size === 4);
        await bsp.reset();
        const admin = db.asActor(await db.insertUser({ role: "admin" }));
        await login("niemand@example.test", falsch, T0);
        await createUser(admin, { email: "neu@example.test", role: "lesen", password: start }, T0);
        const created = await db.getUserByEmail("neu@example.test");
        await login("neu@example.test", falsch, T0);
        const ok = await login("neu@example.test", start, T0);
        expect(ok.ok).toBe(true);
        await changeInitialPassword(
          db.asActor(created as NonNullable<typeof created>),
          neuesPw,
          T0,
        );
        await login("neu@example.test", neuesPw, T0);
        await login("neu@example.test", anmeldePw, T0);
        const entries = await db.auditEntries();
        expect(entries.length).toBeGreaterThanOrEqual(6);
        const text = JSON.stringify(entries);
        const hashes = (await db.allUsers()).map((u) => u.password_hash);
        for (const secret of [falsch, start, neuesPw, anmeldePw, ...hashes]) {
          expect(text).not.toContain(secret);
        }
      }),
      { numRuns: 6 },
    );
  });

  it("REQ-011: [1, 2] jede UPDATE- und DELETE-Anweisung scheitert mit IP011 und ändert nichts (A8)", async () => {
    const column = fc.constantFrom(
      ["occurred_at", "'2000-01-01T00:00:00Z'"],
      ["actor_id", "NULL"],
      ["actor_label", "'manipuliert'"],
      ["action", "'logout'"],
      ["object_type", "'abc'"],
      ["object_id", "5"],
      ["object_label", "'l'"],
      ["parent_type", "'akte'"],
      ["parent_id", "3"],
      ["changes", "'[]'::jsonb"],
    );
    const cond = fc.constantFrom(
      "true",
      "false",
      "id = -1",
      "id > 0",
      "action = 'created'",
      "object_label = 'a'",
      "id = (SELECT min(id) FROM audit_log)",
    );
    const statement = fc.oneof(
      fc.tuple(column, cond).map(([[c, v], w]) => `UPDATE audit_log SET ${c} = ${v} WHERE ${w}`),
      cond.map((w) => `DELETE FROM audit_log WHERE ${w}`),
      fc.constantFrom("DELETE FROM audit_log", "UPDATE audit_log SET object_id = 1"),
    );
    await db.reset();
    await db.insertAuditEntry({ occurredAt: T0, action: "created", objectLabel: "a" });
    await db.insertAuditEntry({ occurredAt: T0, action: "updated", objectLabel: "b" });
    const before = await db.auditEntries();
    await fc.assert(
      fc.asyncProperty(statement, async (sql) => {
        const error = await db.pool.query(sql).then(
          () => undefined,
          (e: unknown) => e as { code?: string },
        );
        expect(error?.code, sql).toBe("IP011");
        expect(await db.auditEntries()).toEqual(before);
      }),
      { numRuns: 25 },
    );
    // Beispiele: TRUNCATE und ein ungültiger Befehl
    const truncate = await db.pool.query("TRUNCATE audit_log").then(
      () => undefined,
      (e: unknown) => e as { code?: string },
    );
    expect(truncate?.code).toBe("IP011");
    await expect(
      db.pool.query("UPDATE audit_log SET occurred_at = 'kein Zeitpunkt'"),
    ).rejects.toThrow();
    expect(await db.auditEntries()).toEqual(before);
  });

  it("REQ-104: [1, 8, 9], REQ-102: [11], REQ-103: [8] die Historie enthält genau die Einträge des Objekts und seiner direkten Kinder, nie login oder user (A9)", async () => {
    const op = fc.oneof(
      fc.record({ kind: fc.constant("anlegen" as const) }),
      fc.record({
        kind: fc.constant("aendern" as const),
        i: fc.nat(5),
        v: fc.integer({ min: 0, max: 9 }),
      }),
      fc.record({ kind: fc.constant("kindAnlegen" as const), i: fc.nat(5) }),
      fc.record({ kind: fc.constant("kindAendern" as const), i: fc.nat(5) }),
      fc.record({ kind: fc.constant("kindLoeschen" as const), i: fc.nat(5) }),
      fc.record({ kind: fc.constant("loeschen" as const), i: fc.nat(5) }),
      fc.record({
        kind: fc.constant("system" as const),
        type: fc.constantFrom("login", "user", "stamm"),
        i: fc.nat(5),
      }),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 14 }), async (ops) => {
        await bsp.reset();
        const actor = db.asActor(await db.insertUser({ role: "bearbeiter" }));
        const objekte: number[] = [];
        const kinder: number[] = [];
        let minute = 0;
        const now = () => new Date(T0.getTime() + Math.floor(minute++ / 2) * 60_000); // Gleichstände
        for (const o of ops) {
          if (o.kind === "anlegen") {
            const r = await bsp.anlegen(actor, { name: `B${objekte.length}` }, now());
            if (r.ok) objekte.push(r.id);
          } else if (o.kind === "aendern" && objekte.length) {
            await bsp.aendern(
              actor,
              objekte[o.i % objekte.length] as number,
              { menge: o.v },
              now(),
            );
          } else if (o.kind === "kindAnlegen" && objekte.length) {
            const r = await bsp.kindAnlegen(
              actor,
              objekte[o.i % objekte.length] as number,
              "k",
              now(),
            );
            if (r.ok) kinder.push(r.id);
          } else if (o.kind === "kindAendern" && kinder.length) {
            await bsp.kindAendern(
              actor,
              kinder[o.i % kinder.length] as number,
              `k${minute}`,
              now(),
            );
          } else if (o.kind === "kindLoeschen" && kinder.length) {
            await bsp.kindLoeschen(actor, kinder[o.i % kinder.length] as number, now());
          } else if (o.kind === "loeschen" && objekte.length) {
            await bsp.loeschen(actor, objekte[o.i % objekte.length] as number, now());
          } else if (o.kind === "system") {
            await db.insertAuditEntry({
              occurredAt: now(),
              objectType: o.type,
              objectId: objekte.length ? (objekte[o.i % objekte.length] as number) : 1,
              objectLabel: `system-${o.type}`,
            });
          }
        }
        const all = await db.auditEntries();
        for (const id of new Set(objekte)) {
          const expected = all
            .filter(
              (e: AuditRow) =>
                (e.object_type === "beispiel" && e.object_id === id) ||
                (e.parent_type === "beispiel" && e.parent_id === id),
            )
            .sort(
              (a, b) =>
                b.occurred_at.getTime() - a.occurred_at.getTime() ||
                Number(BigInt(b.id) - BigInt(a.id)),
            )
            .map((e) => e.id);
          const result = await readObjectHistory(actor, bsp.historienTyp, id, null);
          expect(result.ok).toBe(true);
          if (!result.ok) return;
          expect(result.seite.eintraege.map((e) => e.id)).toEqual(expected);
          expect(
            result.seite.eintraege.every((e) => !["login", "user", "stamm"].includes(e.objektTyp)),
          ).toBe(true);
        }
      }),
      { numRuns: RUNS },
    );
  });
});
