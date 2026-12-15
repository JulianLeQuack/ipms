import { MELDUNG_DOKUMENTE as M } from "./messages";

export const KATEGORIE_TITEL = {
  filing: "Anmeldeunterlagen",
  official_notice: "Amtsbescheid",
  correspondence: "Korrespondenz",
  other: "Sonstiges",
} as const;
export type DocumentCategory = keyof typeof KATEGORIE_TITEL;
export const isCategory = (v: unknown): v is DocumentCategory =>
  typeof v === "string" && Object.hasOwn(KATEGORIE_TITEL, v);

export type DocumentField = "file" | "title" | "category";
export type FieldErrors = Partial<Record<DocumentField, string>>;

export const MAX_BYTES = 25 * 1024 * 1024;
const TITEL_MAX = 200;
const NAME_MAX = 200;

const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** Erlaubte Endungen: Inhaltstyp der Auslieferung und Dateikopf (null: Text ohne Nullbytes). */
const TYPEN: Record<string, { contentType: string; magic: readonly number[] | null }> = {
  pdf: { contentType: "application/pdf", magic: ascii("%PDF-") },
  doc: { contentType: "application/msword", magic: OLE },
  docx: {
    contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    magic: ZIP,
  },
  xls: { contentType: "application/vnd.ms-excel", magic: OLE },
  xlsx: {
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    magic: ZIP,
  },
  png: { contentType: "image/png", magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  jpg: { contentType: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  jpeg: { contentType: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  gif: { contentType: "image/gif", magic: ascii("GIF8") },
  txt: { contentType: "text/plain; charset=utf-8", magic: null },
};

export type PreviewKind = "pdf" | "image" | "text";
/** Ansehbare Typen (REQ-053); Word und Excel nicht. */
export function previewKind(contentType: string): PreviewKind | null {
  if (contentType === "application/pdf") return "pdf";
  if (["image/png", "image/jpeg", "image/gif"].includes(contentType)) return "image";
  if (contentType.startsWith("text/plain")) return "text";
  return null;
}

/** Anzeigename ohne Pfadanteile und Steuerzeichen; null, wenn nichts übrig bleibt. */
export function sanitizeFileName(raw: string): string | null {
  const base = raw.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const chars = [...clean];
  if (chars.length === 0 || clean === "." || clean === "..") return null;
  if (chars.length <= NAME_MAX) return clean;
  // Kürzen, dabei die Endung behalten.
  const dot = clean.lastIndexOf(".");
  const ext = dot > 0 ? clean.slice(dot) : "";
  return (
    [...clean.slice(0, dot > 0 ? dot : clean.length)]
      .slice(0, NAME_MAX - [...ext].length)
      .join("") + ext
  );
}

export type FileCheck = { ok: true; contentType: string } | { ok: false; fehler: string };

/** Prüft Endung, Größe und Dateikopf (REQ-050, 2, 3, 5). */
export function checkFile(name: string, bytes: Uint8Array): FileCheck {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
  const typ = Object.hasOwn(TYPEN, ext) ? TYPEN[ext] : undefined;
  if (!typ) return { ok: false, fehler: M.typUnerlaubt };
  if (bytes.length === 0) return { ok: false, fehler: M.dateiLeer };
  if (bytes.length > MAX_BYTES) return { ok: false, fehler: M.dateiZuGross };
  const passt = typ.magic
    ? typ.magic.every((b, i) => bytes[i] === b)
    : !bytes.subarray(0, 8192).includes(0);
  return passt
    ? { ok: true, contentType: typ.contentType }
    : { ok: false, fehler: M.inhaltPasstNicht };
}

export type UploadInput = { title: string; category: DocumentCategory };

/** Titel und Kategorie; jeder Fehler wird beim Feld gemeldet (REQ-050, 5, 6). */
export function parseUploadFields(
  input: Record<string, unknown>,
): { ok: true; value: UploadInput } | { ok: false; felder: FieldErrors } {
  const felder: FieldErrors = {};
  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title === "") felder.title = M.titelFehlt;
  else if ([...title].length > TITEL_MAX) felder.title = M.titelZuLang;
  const category = isCategory(input.category) ? input.category : null;
  if (category === null) felder.category = M.kategorieUngueltig;
  if (Object.keys(felder).length > 0 || category === null) return { ok: false, felder };
  return { ok: true, value: { title, category } };
}
