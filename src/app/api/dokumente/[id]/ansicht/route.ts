import { Readable } from "node:stream";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { getDownloadInfo } from "@/lib/documents/documents";
import { MELDUNG_DOKUMENTE } from "@/lib/documents/messages";
import { openFile } from "@/lib/documents/storage";
import { previewKind } from "@/lib/documents/validation";
import { requireApiRole } from "../../../../_auth/require-role";

const NO_STORE = { "Cache-Control": "no-store" };
const fehler = (meldung: string, status: number) =>
  Response.json({ fehler: meldung }, { status, headers: NO_STORE });

/** Bild oder PDF zur Ansicht ausliefern (REQ-053); Text liest die Ansichtsseite selbst. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const result = await requireApiRole(ROLLEN_ALLE);
  if ("response" in result) return result.response;
  const { id } = await params;
  const info = await getDownloadInfo(result.user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!info) return fehler(MELDUNG_DOKUMENTE.dokumentNichtGefunden, 404);
  const kind = previewKind(info.contentType);
  if (kind !== "pdf" && kind !== "image") return fehler(MELDUNG_DOKUMENTE.nichtAnsehbar, 415);
  const stream = openFile(info.storageKey);
  const opened = await new Promise<boolean>((resolve) => {
    stream.once("open", () => resolve(true));
    stream.once("error", (error) => {
      console.error("Dokumentdatei nicht lesbar:", (error as Error).message);
      resolve(false);
    });
  });
  if (!opened) return fehler(MELDUNG_DOKUMENTE.dokumentNichtGefunden, 404);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": info.contentType,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      // sandbox blockiert Chromes PDF-Viewer; für PDF daher alles verbieten, nur Einbetten durch die eigene Seite erlauben.
      "Content-Security-Policy":
        kind === "pdf" ? "default-src 'none'; frame-ancestors 'self'" : "sandbox",
      "X-Frame-Options": "SAMEORIGIN",
      ...NO_STORE,
    },
  });
}
