import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, open, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Verzeichnis der Dokumentdateien; im Container ein Volume (design.md). Der Pfad ist ein
 * Laufzeitwert: `turbopackIgnore` hält den Build davon ab, deshalb das ganze Projekt samt
 * lokaler Dokumente ins Artefakt zu kopieren (BUG-4). Alle Dateizugriffe gehen über `filePath`.
 */
export function documentsDir(): string {
  return path.resolve(
    /* turbopackIgnore: true */ process.env.IPMS_DOCUMENTS_DIR || "data/documents",
  );
}

const KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function filePath(key: string): string {
  if (!KEY.test(key)) throw new Error("Ungültiger Speicherschlüssel");
  return path.join(/* turbopackIgnore: true */ documentsDir(), key);
}

/** Schreibt die Datei unter einem neuen zufälligen Schlüssel und liefert ihn. */
export async function storeFile(bytes: Uint8Array): Promise<string> {
  const key = randomUUID();
  await mkdir(/* turbopackIgnore: true */ documentsDir(), { recursive: true });
  await writeFile(/* turbopackIgnore: true */ filePath(key), bytes, { flag: "wx", mode: 0o600 });
  return key;
}

export async function removeFile(key: string): Promise<void> {
  await rm(/* turbopackIgnore: true */ filePath(key), { force: true });
}

export const openFile = (key: string) =>
  createReadStream(/* turbopackIgnore: true */ filePath(key));

/** Liest höchstens `max` Bytes vom Anfang der Datei und meldet, ob mehr folgt. */
export async function readHead(
  key: string,
  max: number,
): Promise<{ bytes: Uint8Array; truncated: boolean }> {
  const handle = await open(/* turbopackIgnore: true */ filePath(key), "r");
  try {
    const buffer = Buffer.alloc(max + 1);
    const { bytesRead } = await handle.read(buffer, 0, max + 1, 0);
    return { bytes: buffer.subarray(0, Math.min(bytesRead, max)), truncated: bytesRead > max };
  } finally {
    await handle.close();
  }
}
