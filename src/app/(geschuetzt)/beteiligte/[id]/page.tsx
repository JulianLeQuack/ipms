import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { listCasesOfParty } from "@/lib/cases/case-parties";
import { ROLLE_TITEL } from "@/lib/cases/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { getParty } from "@/lib/parties/parties";
import { ART_TITEL } from "@/lib/parties/validation";
import { Badge, Karte, Seitenkopf } from "@/components/ui/seite";
import { requireRole } from "../../../_auth/require-role";
import { AendernFormular, LoeschenFormular } from "../forms";

export default async function BeteiligterPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const { id } = await params;
  const party = await getParty(user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!party) notFound();
  const akten = await listCasesOfParty(user, party.id);
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf
        titel={party.name}
        untertitel={`${ART_TITEL[party.kind]} · ${countryName(party.country)}`}
        zurueck={{ href: "/beteiligte", text: "Zurück zu den Beteiligten" }}
      />
      {darfSchreiben ? (
        <Karte titel="Stammdaten" id="stammdaten">
          <AendernFormular laender={countryOptions()} werte={party} />
        </Karte>
      ) : (
        <Karte>
          <dl className="daten">
            <dt>Art</dt>
            <dd>{ART_TITEL[party.kind]}</dd>
            <dt>Anschrift</dt>
            <dd style={{ whiteSpace: "pre-line" }}>{party.address ?? "–"}</dd>
            <dt>Land</dt>
            <dd>{countryName(party.country)}</dd>
            <dt>E-Mail-Adresse</dt>
            <dd>{party.email ?? "–"}</dd>
          </dl>
        </Karte>
      )}
      <Karte titel="Akten" id="akten">
        {akten.length === 0 ? (
          <p className="gedaempft">Keine Akten verknüpft.</p>
        ) : (
          <ul className="liste">
            {akten.map((a) => (
              <li key={`${a.caseId}-${a.role}`}>
                <Link href={`/akten/${a.caseId}`}>
                  <span className="mono">{a.internalNumber}</span> {a.title}
                </Link>
                <Badge>{ROLLE_TITEL[a.role]}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Karte>
      {darfSchreiben ? (
        <Karte titel="Löschen" id="loeschen">
          <p className="gedaempft">
            Ein Beteiligter lässt sich nur löschen, solange er mit keiner Akte verknüpft ist.
          </p>
          <LoeschenFormular beteiligterId={party.id} />
        </Karte>
      ) : null}
    </main>
  );
}
