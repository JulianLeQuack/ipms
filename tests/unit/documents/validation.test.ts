import { describe, expect, it } from "vitest";
import {
  MAX_BYTES,
  checkFile,
  parseUploadFields,
  previewKind,
  sanitizeFileName,
} from "../../../src/lib/documents/validation";

const pdf = new TextEncoder().encode("%PDF-1.7 test");

describe("Dokumentprüfung", () => {
  it("REQ-050: [3] erlaubte Typen mit passendem Inhalt werden angenommen", () => {
    expect(checkFile("a.PDF", pdf)).toEqual({ ok: true, contentType: "application/pdf" });
    expect(checkFile("a.txt", new TextEncoder().encode("Hallo"))).toMatchObject({ ok: true });
    expect(
      checkFile("a.png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])),
    ).toMatchObject({ ok: true });
  });

  it("REQ-050: [3] unerlaubte Endung oder falscher Inhalt wird abgelehnt", () => {
    for (const name of ["a.exe", "a.html", "a.svg", "a", ".pdf", "a.pdf.exe"]) {
      expect(checkFile(name, pdf), name).toMatchObject({ ok: false });
    }
    expect(checkFile("a.png", pdf)).toMatchObject({ ok: false });
    expect(checkFile("a.txt", Uint8Array.from([65, 0, 66]))).toMatchObject({ ok: false });
  });

  it("REQ-050: [2, 5] leere und zu große Dateien werden abgelehnt, 25 MB sind erlaubt", () => {
    expect(checkFile("a.pdf", new Uint8Array(0))).toMatchObject({ ok: false });
    const grenze = new Uint8Array(MAX_BYTES);
    grenze.set(pdf);
    expect(checkFile("a.pdf", grenze)).toMatchObject({ ok: true });
    const zuGross = new Uint8Array(MAX_BYTES + 1);
    zuGross.set(pdf);
    expect(checkFile("a.pdf", zuGross)).toEqual({
      ok: false,
      fehler: "Die Datei ist größer als 25 MB.",
    });
  });

  it("REQ-050: Anzeigename ohne Pfadanteile und Steuerzeichen, höchstens 200 Zeichen", () => {
    expect(sanitizeFileName("..\\..\\etc/passwd.txt")).toBe("passwd.txt");
    expect(sanitizeFileName("a\u0000b\n.pdf")).toBe("ab.pdf");
    expect(sanitizeFileName("..")).toBeNull();
    expect(sanitizeFileName("   ")).toBeNull();
    const lang = sanitizeFileName(`${"x".repeat(300)}.pdf`) ?? "";
    expect([...lang].length).toBe(200);
    expect(lang.endsWith(".pdf")).toBe(true);
  });

  it("REQ-050: [5, 6] Titel und Kategorie werden je Feld geprüft", () => {
    const r = parseUploadFields({ title: "  ", category: "x" });
    expect(!r.ok && Object.keys(r.felder).sort()).toEqual(["category", "title"]);
    const lang = parseUploadFields({ title: "x".repeat(201), category: "filing" });
    expect(!lang.ok && Object.keys(lang.felder)).toEqual(["title"]);
    expect(parseUploadFields({ title: " Bescheid ", category: "official_notice" })).toEqual({
      ok: true,
      value: { title: "Bescheid", category: "official_notice" },
    });
  });

  it("REQ-053: [1, 2, 5] nur PDF, Bilder und Text sind ansehbar, Word und Excel nicht", () => {
    expect(previewKind("application/pdf")).toBe("pdf");
    expect(previewKind("image/png")).toBe("image");
    expect(previewKind("text/plain; charset=utf-8")).toBe("text");
    expect(previewKind("application/msword")).toBeNull();
    expect(
      previewKind("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ).toBeNull();
    expect(previewKind("text/html")).toBeNull();
    expect(previewKind("image/svg+xml")).toBeNull();
  });
});
