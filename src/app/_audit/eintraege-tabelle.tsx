import { MELDUNG_AUDIT } from "@/lib/audit/messages";
import type { ProtokollEintrag } from "@/lib/audit/read";

const KEIN_WERT = "–";

function wert(v: string | null | undefined): string {
  if (v === undefined) return KEIN_WERT;
  return v === null ? "(leer)" : v;
}

/** Gemeinsame Tabelle für das Gesamtprotokoll und die Historien der Fachdaten-Features. */
export function EintraegeTabelle({ eintraege }: { eintraege: readonly ProtokollEintrag[] }) {
  if (eintraege.length === 0) return <p className="leerzustand">{MELDUNG_AUDIT.keineEintraege}</p>;
  return (
    <div className="tabelle-rahmen">
      <table>
        <thead>
          <tr>
            <th scope="col">Zeitpunkt</th>
            <th scope="col">Benutzer</th>
            <th scope="col">Ereignis</th>
            <th scope="col">Objekttyp</th>
            <th scope="col">Objekt</th>
            <th scope="col">Änderungen</th>
          </tr>
        </thead>
        <tbody>
          {eintraege.map((e) => (
            <tr key={e.id}>
              <td className="zeitpunkt">{e.zeitpunktText}</td>
              <td>{e.benutzer}</td>
              <td>{e.aktionText}</td>
              <td>{e.objektTypText}</td>
              <td>{e.objekt ?? KEIN_WERT}</td>
              <td>
                {e.aenderungen.length > 0 ? (
                  <ul className="aenderungen">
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
    </div>
  );
}
