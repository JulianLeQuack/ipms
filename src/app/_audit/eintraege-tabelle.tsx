import { MELDUNG_AUDIT } from "@/lib/audit/messages";
import type { ProtokollEintrag } from "@/lib/audit/read";

const KEIN_WERT = "–";

function wert(v: string | null | undefined): string {
  if (v === undefined) return KEIN_WERT;
  return v === null ? "(leer)" : v;
}

/** Gemeinsame Tabelle für das Gesamtprotokoll und die Historien der Fachdaten-Features. */
export function EintraegeTabelle({ eintraege }: { eintraege: readonly ProtokollEintrag[] }) {
  if (eintraege.length === 0) return <p>{MELDUNG_AUDIT.keineEintraege}</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Zeitpunkt</th>
          <th>Benutzer</th>
          <th>Ereignis</th>
          <th>Objekttyp</th>
          <th>Objekt</th>
          <th>Änderungen</th>
        </tr>
      </thead>
      <tbody>
        {eintraege.map((e) => (
          <tr key={e.id}>
            <td>{e.zeitpunktText}</td>
            <td>{e.benutzer}</td>
            <td>{e.aktionText}</td>
            <td>{e.objektTypText}</td>
            <td>{e.objekt ?? KEIN_WERT}</td>
            <td>
              {e.aenderungen.length > 0 ? (
                <ul>
                  {e.aenderungen.map((c, i) => (
                    <li key={`${c.feld}-${i}`}>
                      {c.feld}: {wert(c.alt)} → {wert(c.neu)}
                    </li>
                  ))}
                </ul>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
