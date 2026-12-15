import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { listCasesOfParty } from "@/lib/cases/case-parties";
import { ROLLE_TITEL } from "@/lib/cases/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { getParty } from "@/lib/parties/parties";
import { ART_TITEL } from "@/lib/parties/validation";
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
      <p>
        <Link href="/beteiligte">Zurück zu den Beteiligten</Link>
      </p>
      <h1>{party.name}</h1>
      {darfSchreiben ? (
        <>
          <AendernFormular laender={countryOptions()} werte={party} />
          <h2>Löschen</h2>
          <LoeschenFormular beteiligterId={party.id} />
        </>
      ) : (
        <dl>
          <dt>Art</dt>
          <dd>{ART_TITEL[party.kind]}</dd>
          <dt>Anschrift</dt>
          <dd style={{ whiteSpace: "pre-line" }}>{party.address ?? "–"}</dd>
          <dt>Land</dt>
          <dd>{countryName(party.country)}</dd>
          <dt>E-Mail-Adresse</dt>
          <dd>{party.email ?? "–"}</dd>
        </dl>
      )}
      <h2>Akten</h2>
      {akten.length === 0 ? (
        <p>Keine Akten verknüpft.</p>
      ) : (
        <ul>
          {akten.map((a) => (
            <li key={`${a.caseId}-${a.role}`}>
              <Link href={`/akten/${a.caseId}`}>
                {a.internalNumber} {a.title}
              </Link>{" "}
              ({ROLLE_TITEL[a.role]})
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
