import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { getCase } from "@/lib/cases/cases";
import { STATUS_TITEL, TYP_TITEL, formatDate } from "@/lib/cases/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { requireRole } from "../../../_auth/require-role";
import { AendernFormular, StatusFormular } from "../forms";

export default async function AktePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const { id } = await params;
  const akte = await getCase(user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!akte) notFound();
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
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
