import { Readable } from "node:stream";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { getDownloadInfo } from "@/lib/documents/documents";
import { MELDUNG_DOKUMENTE } from "@/lib/documents/messages";
import { openFile } from "@/lib/documents/storage";
import { requireApiRole } from "../../../_auth/require-role";

const NO_STORE = { "Cache-Control": "no-store" };

/** Dokument herunterladen (REQ-051): nie im Browser darstellen, immer als Anhang. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const result = await requireApiRole(ROLLEN_ALLE);
  if ("response" in result) return result.response;
  const { id } = await params;
  const info = await getDownloadInfo(result.user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  const notFound = () =>
    Response.json(
      { fehler: MELDUNG_DOKUMENTE.dokumentNichtGefunden },
      { status: 404, headers: NO_STORE },
    );
  if (!info) return notFound();
  const stream = openFile(info.storageKey);
  // Fehlt die Datei trotz Eintrag, bevor Daten fließen, gilt das Dokument als nicht verfügbar.
  const opened = await new Promise<boolean>((resolve) => {
    stream.once("open", () => resolve(true));
    stream.once("error", (error) => {
      console.error("Dokumentdatei nicht lesbar:", (error as Error).message);
      resolve(false);
    });
  });
  if (!opened) return notFound();
  const ascii = info.originalName.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": info.contentType,
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(info.originalName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      ...NO_STORE,
    },
  });
}
