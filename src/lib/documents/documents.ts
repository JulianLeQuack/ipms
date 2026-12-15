import { MELDUNG_AUDIT } from "../audit/messages";
import { AuditWriteError, actorFromUser, recordChange, type AuditRecord } from "../audit/record";
import {
  ForbiddenError,
  ROLLEN_ALLE,
  ROLLEN_BEARBEITEN,
  authorize,
  type SessionUser,
} from "../auth/roles";
import { formatDate } from "../cases/validation";
import { withTransaction } from "../db/pool";
import { MELDUNG_DOKUMENTE as M } from "./messages";
import { removeFile, storeFile } from "./storage";
import {
  KATEGORIE_TITEL,
  checkFile,
  parseUploadFields,
  sanitizeFileName,
  type DocumentCategory,
  type FieldErrors,
} from "./validation";

export type CaseDocument = {
  id: number;
  title: string;
  category: DocumentCategory;
  originalName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string; // JJJJ-MM-TT, Kalendertag in Berlin
  uploadedBy: string;
};
export type DownloadInfo = {
  caseId: number;
  storageKey: string;
  originalName: string;
  contentType: string;
};
export type UploadFile = { name: string; bytes: Uint8Array };
export type UploadResult =
  { ok: true; id: number } | { ok: false; felder: FieldErrors; allgemein?: string };
export type DeleteResult = { ok: true } | { ok: false; fehler: string };

const MAX_ID = 2_147_483_647;
const parseId = (id: unknown): number | null =>
  typeof id === "number" && Number.isInteger(id) && id >= 1 && id <= MAX_ID ? id : null;

function requireWriter(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_BEARBEITEN).ok) throw new ForbiddenError();
}
function requireReader(actor: SessionUser): void {
  if (!authorize(actor, ROLLEN_ALLE).ok) throw new ForbiddenError();
}

/** Größe in deutscher Schreibweise, z. B. "1,5 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const [value, unit] = bytes < 1024 * 1024 ? [bytes / 1024, "KB"] : [bytes / (1024 * 1024), "MB"];
  return `${value.toLocaleString("de-DE", { maximumFractionDigits: 1 })} ${unit}`;
}

/** Datei und Eintrag anlegen (REQ-050); ohne Eintrag bleibt keine Datei zurück. */
export async function uploadDocument(
  actor: SessionUser,
  caseId: unknown,
  input: Record<string, unknown>,
  file: UploadFile | null,
  now: Date = new Date(),
): Promise<UploadResult> {
  requireWriter(actor);
  const fields = parseUploadFields(input);
  const felder: FieldErrors = fields.ok ? {} : { ...fields.felder };
  const name = file ? sanitizeFileName(file.name) : null;
  let contentType = "";
  if (!file || file.name === "") felder.file = M.dateiFehlt;
  else if (name === null) felder.file = M.dateinameUngueltig;
  else {
    const check = checkFile(name, file.bytes);
    if (check.ok) contentType = check.contentType;
    else felder.file = check.fehler;
  }
  if (!fields.ok || !file || name === null || Object.keys(felder).length > 0) {
    return { ok: false, felder };
  }
  const cid = parseId(caseId);
  if (cid === null) return { ok: false, felder: {}, allgemein: M.akteNichtGefunden };
  const { title, category } = fields.value;

  let key: string;
  try {
    key = await storeFile(file.bytes);
  } catch (error) {
    console.error("Dokumentdatei konnte nicht gespeichert werden:", (error as Error).message);
    return { ok: false, felder: {}, allgemein: M.speichernFehlgeschlagen };
  }
  const record: AuditRecord = {
    Titel: title,
    Kategorie: KATEGORIE_TITEL[category],
    Dateiname: name,
    Größe: formatSize(file.bytes.length),
  };
  try {
    return await withTransaction(async (client): Promise<UploadResult> => {
      const c = await client.query<{ internal_number: string }>(
        "SELECT internal_number FROM cases WHERE id = $1 FOR SHARE",
        [cid],
      );
      if (!c.rows[0]) {
        await removeFile(key);
        return { ok: false, felder: {}, allgemein: M.akteNichtGefunden };
      }
      const ins = await client.query<{ id: number }>(
        `INSERT INTO documents (case_id, title, category, original_name, content_type, size_bytes,
                                storage_key, uploaded_by, uploaded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [cid, title, category, name, contentType, file.bytes.length, key, actor.id, now],
      );
      const row = ins.rows[0] as { id: number };
      await recordChange(
        client,
        {
          actor: actorFromUser(actor),
          object: { type: "document", id: row.id },
          objectLabel: `${c.rows[0].internal_number} ${title}`,
          parent: { type: "case", id: cid },
          before: null,
          after: record,
        },
        now,
      );
      return { ok: true, id: row.id };
    }, "uploadDocument");
  } catch (error) {
    await removeFile(key).catch((e: unknown) =>
      console.error("Verwaiste Dokumentdatei nicht entfernt:", (e as Error).message),
    );
    if (error instanceof AuditWriteError) {
      return { ok: false, felder: {}, allgemein: MELDUNG_AUDIT.nichtProtokolliert };
    }
    throw error;
  }
}

/** Dokumente einer Akte, neueste zuerst (REQ-050, 1). */
export async function listCaseDocuments(
  actor: SessionUser,
  caseId: unknown,
): Promise<CaseDocument[]> {
  requireReader(actor);
  const id = parseId(caseId);
  if (id === null) return [];
  return withTransaction(async (client) => {
    const { rows } = await client.query<CaseDocument>(
      `SELECT d.id, d.title, d.category, d.original_name AS "originalName",
              d.size_bytes AS "sizeBytes", d.content_type AS "contentType",
              to_char(d.uploaded_at AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD') AS "uploadedAt",
              u.email AS "uploadedBy"
       FROM documents d JOIN users u ON u.id = d.uploaded_by
       WHERE d.case_id = $1
       ORDER BY d.uploaded_at DESC, d.id DESC`,
      [id],
    );
    return rows;
  }, "listCaseDocuments");
}

/** Angaben zum Ausliefern (REQ-051); null, wenn es das Dokument nicht gibt. */
export async function getDownloadInfo(
  actor: SessionUser,
  documentId: unknown,
): Promise<DownloadInfo | null> {
  requireReader(actor);
  const id = parseId(documentId);
  if (id === null) return null;
  return withTransaction(async (client) => {
    const { rows } = await client.query<DownloadInfo>(
      `SELECT case_id AS "caseId", storage_key::text AS "storageKey", original_name AS "originalName",
              content_type AS "contentType"
       FROM documents WHERE id = $1`,
      [id],
    );
    return rows[0] ?? null;
  }, "getDownloadInfo");
}

/** Dokument endgültig löschen (REQ-052); die Datei folgt nach dem Commit. */
export async function deleteDocument(
  actor: SessionUser,
  documentId: unknown,
  now: Date = new Date(),
): Promise<DeleteResult> {
  requireWriter(actor);
  const id = parseId(documentId);
  if (id === null) return { ok: false, fehler: M.dokumentNichtGefunden };
  let key: string | null;
  try {
    key = await withTransaction(async (client): Promise<string | null> => {
      const { rows } = await client.query<{
        case_id: number;
        title: string;
        category: DocumentCategory;
        original_name: string;
        size_bytes: number;
        storage_key: string;
        uploaded_at: string;
        internal_number: string;
      }>(
        `SELECT d.case_id, d.title, d.category, d.original_name, d.size_bytes,
                d.storage_key::text, to_char(d.uploaded_at AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD') AS uploaded_at,
                c.internal_number
         FROM documents d JOIN cases c ON c.id = d.case_id
         WHERE d.id = $1 FOR UPDATE OF d`,
        [id],
      );
      const r = rows[0];
      if (!r) return null;
      await client.query("DELETE FROM documents WHERE id = $1", [id]);
      await recordChange(
        client,
        {
          actor: actorFromUser(actor),
          object: { type: "document", id },
          objectLabel: `${r.internal_number} ${r.title}`,
          parent: { type: "case", id: r.case_id },
          before: {
            Titel: r.title,
            Kategorie: KATEGORIE_TITEL[r.category],
            Dateiname: r.original_name,
            Größe: formatSize(r.size_bytes),
            "Hochgeladen am": formatDate(r.uploaded_at),
          },
          after: null,
        },
        now,
      );
      return r.storage_key;
    }, "deleteDocument");
  } catch (error) {
    if (error instanceof AuditWriteError) {
      return { ok: false, fehler: MELDUNG_AUDIT.nichtProtokolliert };
    }
    throw error;
  }
  if (key === null) return { ok: false, fehler: M.dokumentNichtGefunden };
  await removeFile(key).catch((e: unknown) =>
    console.error("Verwaiste Dokumentdatei nicht entfernt:", (e as Error).message),
  );
  return { ok: true };
}
