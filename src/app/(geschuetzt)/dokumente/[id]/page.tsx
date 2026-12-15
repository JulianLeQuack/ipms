import Link from "next/link";
import type { ReactNode } from "react";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { getDownloadInfo } from "@/lib/documents/documents";
import { MELDUNG_DOKUMENTE as M } from "@/lib/documents/messages";
import { readHead } from "@/lib/documents/storage";
import { previewKind } from "@/lib/documents/validation";
import { requireRole } from "../../../_auth/require-role";

const TEXT_MAX = 1024 * 1024;

/** Gleicher Seitenrahmen wie alle Seiten (REQ-133, 1). */
function Rahmen({ children }: { children: ReactNode }) {
  return (
    <main id="inhalt" tabIndex={-1}>
      {children}
    </main>
  );
}

/** Dokument ansehen (REQ-053): ohne Client-JavaScript, Inhalt nie als Seite ausgeführt. */
export default async function DokumentPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const { id } = await params;
  const info = await getDownloadInfo(user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!info) return <Rahmen>{<p role="alert">{M.dokumentNichtGefunden}</p>}</Rahmen>;
  const kind = previewKind(info.contentType);
  const zurueck = <Link href={`/akten/${info.caseId}?bereich=dokumente`}>Zurück zur Akte</Link>;
  if (kind === null) {
    return (
      <Rahmen>
        <p role="alert">{M.nichtAnsehbar}</p>
        <p>
          <a href={`/api/dokumente/${id}`}>{info.originalName} herunterladen</a> · {zurueck}
        </p>
      </Rahmen>
    );
  }
  let text: { content: string; truncated: boolean } | null = null;
  if (kind === "text") {
    try {
      const head = await readHead(info.storageKey, TEXT_MAX);
      text = {
        content: new TextDecoder("utf-8").decode(head.bytes),
        truncated: head.truncated,
      };
    } catch (error) {
      console.error("Dokumentdatei nicht lesbar:", (error as Error).message);
      return <Rahmen>{<p role="alert">{M.dokumentNichtGefunden}</p>}</Rahmen>;
    }
  }
  return (
    <Rahmen>
      <h1>{info.originalName}</h1>
      <p>
        <a href={`/api/dokumente/${id}`}>Herunterladen</a> · {zurueck}
      </p>
      {kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- geschützte Route, keine Optimierung gewünscht
        <img
          src={`/api/dokumente/${id}/ansicht`}
          alt={info.originalName}
          style={{ maxWidth: "100%" }}
        />
      ) : null}
      {kind === "pdf" ? (
        <iframe
          src={`/api/dokumente/${id}/ansicht`}
          title={info.originalName}
          style={{ width: "100%", height: "80vh", border: "1px solid #888" }}
        />
      ) : null}
      {text ? (
        <>
          {text.truncated ? <p role="status">{M.textGekuerzt}</p> : null}
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text.content}</pre>
        </>
      ) : null}
    </Rahmen>
  );
}
