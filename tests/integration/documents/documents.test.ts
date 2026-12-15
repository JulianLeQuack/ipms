import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCase } from "../../../src/lib/cases/cases";
import {
  deleteDocument,
  getDownloadInfo,
  listCaseDocuments,
  uploadDocument,
} from "../../../src/lib/documents/documents";
import { openFile, readHead } from "../../../src/lib/documents/storage";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();
const T0 = new Date("2026-03-10T08:00:00.000Z");
const dir = mkdtempSync(path.join(tmpdir(), "ipms-docs-"));
let before: string | undefined;
beforeAll(() => {
  before = process.env.IPMS_DOCUMENTS_DIR;
  process.env.IPMS_DOCUMENTS_DIR = dir;
});
afterAll(() => {
  if (before === undefined) delete process.env.IPMS_DOCUMENTS_DIR;
  else process.env.IPMS_DOCUMENTS_DIR = before;
  rmSync(dir, { recursive: true, force: true });
});

const PDF = { name: "Bescheid.pdf", bytes: new TextEncoder().encode("%PDF-1.7 Inhalt") };
const FIELDS = { title: "Amtsbescheid März", category: "official_notice" };
const files = () => readdirSync(dir).length;

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
async function setup() {
  const actor = await actorWith("bearbeiter");
  const c = await createCase(actor, { type: "patent", title: "Verfahren X", country: "DE" }, T0);
  if (!c.ok) throw new Error("setup");
  return { actor, caseId: c.id };
}
async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}
async function read(key: string): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of openFile(key)) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString();
}

describe("Dokumente", () => {
  it("REQ-050: [1, 8] REQ-051: [1] Dokument wird gespeichert, aufgelistet, protokolliert und geliefert", async () => {
    const { actor, caseId } = await setup();
    const n = files();
    const r = await uploadDocument(actor, caseId, FIELDS, PDF, T0);
    expect(r.ok).toBe(true);
    expect(files()).toBe(n + 1);
    const list = await listCaseDocuments(actor, caseId);
    expect(list).toEqual([
      {
        id: expect.any(Number),
        title: "Amtsbescheid März",
        category: "official_notice",
        originalName: "Bescheid.pdf",
        contentType: "application/pdf",
        sizeBytes: PDF.bytes.length,
        uploadedAt: "2026-03-10",
        uploadedBy: expect.any(String),
      },
    ]);
    const info = await getDownloadInfo(actor, list[0]?.id);
    expect(info).toMatchObject({ originalName: "Bescheid.pdf", contentType: "application/pdf" });
    expect(await read(info?.storageKey ?? "")).toBe("%PDF-1.7 Inhalt");
    // Der Speichername hängt nicht vom Dateinamen des Nutzers ab.
    expect(info?.storageKey).toMatch(/^[0-9a-f-]{36}$/);
    const entry = (await db.auditEntries()).find((e) => e.object_type === "document");
    expect(entry).toMatchObject({ action: "created", parent_type: "case", parent_id: caseId });
    expect(entry?.changes).toContainEqual({ feld: "Titel", neu: "Amtsbescheid März" });
  });

  it("REQ-050: [2, 3, 5, 6] ungültige Eingaben werden je Feld abgelehnt, ohne Datei und Eintrag", async () => {
    const { actor, caseId } = await setup();
    const n = files();
    const cases: [Record<string, unknown>, Parameters<typeof uploadDocument>[3], string[]][] = [
      [FIELDS, null, ["file"]],
      [FIELDS, { name: "x.exe", bytes: PDF.bytes }, ["file"]],
      [FIELDS, { name: "x.pdf", bytes: new Uint8Array(0) }, ["file"]],
      [FIELDS, { name: "x.pdf", bytes: new Uint8Array(25 * 1024 * 1024 + 1) }, ["file"]],
      [{ title: "", category: "nope" }, PDF, ["title", "category"]],
      [{ title: "", category: "nope" }, null, ["title", "category", "file"]],
    ];
    for (const [input, file, expected] of cases) {
      const r = await uploadDocument(actor, caseId, input, file, T0);
      expect(!r.ok && Object.keys(r.felder).sort()).toEqual(expected.sort());
    }
    expect(files()).toBe(n);
    expect(await listCaseDocuments(actor, caseId)).toEqual([]);
  });

  it("REQ-050: [4] scheitert das Speichern der Datei, entsteht kein Eintrag", async () => {
    const { actor, caseId } = await setup();
    const blocker = path.join(dir, "blockiert");
    writeFileSync(blocker, "x"); // Datei statt Verzeichnis
    const saved = process.env.IPMS_DOCUMENTS_DIR;
    process.env.IPMS_DOCUMENTS_DIR = blocker;
    const silent = console.error;
    console.error = () => undefined;
    try {
      const r = await uploadDocument(actor, caseId, FIELDS, PDF, T0);
      expect(r).toMatchObject({
        ok: false,
        allgemein: expect.stringContaining("nicht gespeichert"),
      });
    } finally {
      console.error = silent;
      process.env.IPMS_DOCUMENTS_DIR = saved;
    }
    expect(await listCaseDocuments(actor, caseId)).toEqual([]);
  });

  it("REQ-050: [7] unbekannte Akte wird mit Hinweis abgelehnt, die Datei bleibt nicht liegen", async () => {
    const { actor } = await setup();
    const n = files();
    const r = await uploadDocument(actor, 9999, FIELDS, PDF, T0);
    expect(r).toEqual({ ok: false, felder: {}, allgemein: "Akte nicht gefunden." });
    expect(files()).toBe(n);
  });

  it("REQ-050: [8] REQ-052: [4] ohne Protokolleintrag wird weder gespeichert noch gelöscht", async () => {
    const { actor, caseId } = await setup();
    const ok = await uploadDocument(actor, caseId, FIELDS, PDF, T0);
    if (!ok.ok) throw new Error("setup");
    const n = files();
    const silent = console.error;
    console.error = () => undefined;
    await db.failAuditInserts();
    try {
      const up = await uploadDocument(actor, caseId, FIELDS, PDF, T0);
      expect(up).toMatchObject({ ok: false, allgemein: expect.stringContaining("protokolliert") });
      expect(files()).toBe(n);
      const del = await deleteDocument(actor, ok.id, T0);
      expect(del).toMatchObject({ ok: false });
    } finally {
      await db.restoreAuditInserts();
      console.error = silent;
    }
    expect(await listCaseDocuments(actor, caseId)).toHaveLength(1);
    expect(files()).toBe(n);
  });

  it("REQ-050: [9] REQ-052: [2] Rolle Lesen darf nicht hochladen oder löschen, aber ansehen", async () => {
    const { actor, caseId } = await setup();
    const up = await uploadDocument(actor, caseId, FIELDS, PDF, T0);
    if (!up.ok) throw new Error("setup");
    const reader = await actorWith("lesen");
    await expectForbidden(uploadDocument(reader, caseId, FIELDS, PDF, T0));
    await expectForbidden(deleteDocument(reader, up.id, T0));
    expect(await listCaseDocuments(reader, caseId)).toHaveLength(1);
    expect(await getDownloadInfo(reader, up.id)).not.toBeNull();
  });

  it("REQ-051: [3] unbekanntes Dokument liefert nichts", async () => {
    const { actor } = await setup();
    expect(await getDownloadInfo(actor, 424242)).toBeNull();
    expect(await getDownloadInfo(actor, "abc")).toBeNull();
  });

  it("REQ-052: [1, 3] Löschen entfernt Eintrag und Datei, protokolliert den alten Wert, zweites Löschen meldet", async () => {
    const { actor, caseId } = await setup();
    const up = await uploadDocument(actor, caseId, FIELDS, PDF, T0);
    if (!up.ok) throw new Error("setup");
    const key = (await getDownloadInfo(actor, up.id))?.storageKey ?? "";
    expect(readFileSync(path.join(dir, key), "utf8")).toContain("%PDF");
    expect(await deleteDocument(actor, up.id, T0)).toEqual({ ok: true });
    expect(await listCaseDocuments(actor, caseId)).toEqual([]);
    expect(readdirSync(dir)).not.toContain(key);
    const entry = (await db.auditEntries()).filter((e) => e.object_type === "document").at(-1);
    expect(entry).toMatchObject({ action: "deleted", parent_id: caseId });
    expect(entry?.changes).toContainEqual({ feld: "Titel", alt: "Amtsbescheid März" });
    expect(await deleteDocument(actor, up.id, T0)).toEqual({
      ok: false,
      fehler: "Dokument nicht gefunden.",
    });
  });

  it("REQ-053: [7] readHead liefert den Anfang und meldet Kürzung; Info nennt die Akte", async () => {
    const { actor, caseId } = await setup();
    const text = { name: "Notiz.txt", bytes: new TextEncoder().encode("abcdefghij") };
    const up = await uploadDocument(actor, caseId, { title: "Notiz", category: "other" }, text, T0);
    if (!up.ok) throw new Error("upload");
    const info = await getDownloadInfo(actor, up.id);
    expect(info).toMatchObject({ caseId, contentType: "text/plain; charset=utf-8" });
    const key = info?.storageKey ?? "";
    const kurz = await readHead(key, 4);
    expect([new TextDecoder().decode(kurz.bytes), kurz.truncated]).toEqual(["abcd", true]);
    const voll = await readHead(key, 10);
    expect([new TextDecoder().decode(voll.bytes), voll.truncated]).toEqual(["abcdefghij", false]);
  });
});
