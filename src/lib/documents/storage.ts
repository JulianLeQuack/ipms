import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/** Verzeichnis der Dokumentdateien; im Container ein Volume (design.md). */
export function documentsDir(): string {
  return path.resolve(process.env.IPMS_DOCUMENTS_DIR || "data/documents");
}

const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function filePath(key: string): string {
  if (!KEY.test(key)) throw new Error("Ungültiger Speicherschlüssel");
  return path.join(documentsDir(), key);
}

/** Schreibt die Datei unter einem neuen zufälligen Schlüssel und liefert ihn. */
export async function storeFile(bytes: Uint8Array): Promise<string> {
  const key = randomUUID();
  await mkdir(documentsDir(), { recursive: true });
  await writeFile(filePath(key), bytes, { flag: "wx", mode: 0o600 });
  return key;
}

export async function removeFile(key: string): Promise<void> {
  await rm(filePath(key), { force: true });
}

export const openFile = (key: string) => createReadStream(filePath(key));
