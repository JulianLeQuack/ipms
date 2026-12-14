import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { listCaseParties } from "@/lib/cases/case-parties";
import { getCase } from "@/lib/cases/cases";
import { ROLLE_TITEL, STATUS_TITEL, TYP_TITEL, formatDate } from "@/lib/cases/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { searchParties } from "@/lib/parties/parties";
import { requireRole } from "../../../_auth/require-role";
import {
  AendernFormular,
  BeteiligterHinzufuegenFormular,
  EntfernenFormular,
  StatusFormular,
} from "../forms";

export default async function AktePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const { id } = await params;
  const akte = await getCase(user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!akte) notFound();
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const beteiligte = await listCaseParties(user, akte.id);
  const auswahl = darfSchreiben ? await searchParties(user, "") : [];
  const werte = {
    ...akte,
    filingDate: formatDate(akte.filingDate),
    publicationDate: formatDate(akte.publicationDate),
    grantDate: formatDate(akte.grantDate),
  };
  return (
    <main>
      <p>
        <Link href="/akten">Zurück zu den Akten</Link>
      </p>
      <h1>
        {akte.internalNumber} {akte.title}
      </h1>
      <p>
        Status: {STATUS_TITEL[akte.status]} (seit {formatDate(akte.statusDate)})
      </p>
      <h2>Beteiligte</h2>
      {beteiligte.length === 0 ? (
        <p>Keine Beteiligten verknüpft.</p>
      ) : (
        <ul>
          {beteiligte.map((b) => (
            <li key={b.id}>
              {ROLLE_TITEL[b.role]}: <Link href={`/beteiligte/${b.partyId}`}>{b.partyName}</Link>
              {darfSchreiben ? <EntfernenFormular akteId={akte.id} verknuepfungId={b.id} /> : null}
            </li>
          ))}
        </ul>
      )}
      {darfSchreiben && auswahl.length > 0 ? (
        <BeteiligterHinzufuegenFormular
          akteId={akte.id}
          beteiligte={auswahl}
          rollen={ROLLE_TITEL}
        />
      ) : null}
      {darfSchreiben ? (
        <>
          <h2>Status ändern</h2>
          <StatusFormular akteId={akte.id} status={akte.status} stati={STATUS_TITEL} />
          <h2>Daten</h2>
          <AendernFormular laender={countryOptions()} typen={TYP_TITEL} werte={werte} />
        </>
      ) : (
        <dl>
          <dt>Typ</dt>
          <dd>{TYP_TITEL[akte.type]}</dd>
          <dt>Land</dt>
          <dd>{countryName(akte.country)}</dd>
          <dt>Amtliches Aktenzeichen</dt>
          <dd>{akte.officialNumber ?? "–"}</dd>
          <dt>Anmeldedatum</dt>
          <dd>{werte.filingDate || "–"}</dd>
          <dt>Veröffentlichungsdatum</dt>
          <dd>{werte.publicationDate || "–"}</dd>
          <dt>Erteilungsdatum</dt>
          <dd>{werte.grantDate || "–"}</dd>
        </dl>
      )}
    </main>
  );
}
