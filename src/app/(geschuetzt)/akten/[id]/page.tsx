import Link from "next/link";
import { notFound } from "next/navigation";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { listCaseParties } from "@/lib/cases/case-parties";
import { formatSize, listCaseDocuments } from "@/lib/documents/documents";
import { KATEGORIE_TITEL, previewKind } from "@/lib/documents/validation";
import { listCaseDeadlines } from "@/lib/deadlines/deadlines";
import { ART_TITEL } from "@/lib/deadlines/validation";
import { listFamily } from "@/lib/cases/families";
import { getCase } from "@/lib/cases/cases";
import { ROLLE_TITEL, STATUS_TITEL, TYP_TITEL, formatDate } from "@/lib/cases/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { searchParties } from "@/lib/parties/parties";
import { requireRole } from "../../../_auth/require-role";
import { DokumentFormular, LoeschenFormular } from "../dokumente-forms";
import { ErledigenFormular, FristFormular } from "../fristen-forms";
import {
  AendernFormular,
  BeteiligterHinzufuegenFormular,
  EntfernenFormular,
  FamilieFormular,
  StatusFormular,
} from "../forms";

export default async function AktePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const { id } = await params;
  const akte = await getCase(user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!akte) notFound();
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const beteiligte = await listCaseParties(user, akte.id);
  const familie = await listFamily(user, akte.id);
  const fristen = await listCaseDeadlines(user, akte.id);
  const dokumente = await listCaseDocuments(user, akte.id);
  const auswahl = darfSchreiben ? await searchParties(user, "") : [];
  const werte = {
    ...akte,
    filingDate: formatDate(akte.filingDate),
    publicationDate: formatDate(akte.publicationDate),
    grantDate: formatDate(akte.grantDate),
  };
  return (
    <main id="inhalt" tabIndex={-1}>
      <p>
        <Link href="/akten">Zurück zu den Akten</Link>
      </p>
      <h1>
        {akte.internalNumber} {akte.title}
      </h1>
      <p>
        Status: {STATUS_TITEL[akte.status]} (seit {formatDate(akte.statusDate)})
      </p>
      <nav aria-label="Abschnitte dieser Akte" className="abschnittsnavigation">
        <a href="#beteiligte">Beteiligte</a>
        <a href="#fristen">Fristen</a>
        <a href="#dokumente">Dokumente</a>
        <a href="#familie">Familie</a>
        {darfSchreiben ? <a href="#status">Status ändern</a> : null}
        {darfSchreiben ? <a href="#daten">Daten</a> : null}
      </nav>
      <h2 id="beteiligte">Beteiligte</h2>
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
      <h2 id="fristen">Fristen</h2>
      {fristen.length === 0 ? (
        <p>Keine Fristen erfasst.</p>
      ) : (
        <ul>
          {fristen.map((f) => (
            <li key={f.id}>
              {formatDate(f.dueDate)} {ART_TITEL[f.kind]}
              {f.description ? `: ${f.description}` : ""}
              {f.kind === "annual_fee" && f.amount !== null && f.currency !== null
                ? ` (Gebührenjahr ${f.feeYear}, ${Number(f.amount).toLocaleString("de-DE", { style: "currency", currency: f.currency })})`
                : ""}
              {" – "}
              {f.overdue ? <strong>überfällig – </strong> : null}
              {f.status === "done"
                ? `erledigt am ${formatDate(f.doneDate)} von ${f.doneBy ?? "–"}`
                : "offen"}
              {darfSchreiben && f.status === "open" ? (
                <ErledigenFormular akteId={akte.id} fristId={f.id} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {darfSchreiben ? <FristFormular akteId={akte.id} arten={ART_TITEL} /> : null}
      <h2 id="dokumente">Dokumente</h2>
      {dokumente.length === 0 ? (
        <p>Keine Dokumente vorhanden.</p>
      ) : (
        <ul>
          {dokumente.map((d) => (
            <li key={d.id}>
              {d.title} ({KATEGORIE_TITEL[d.category]}):{" "}
              <a href={`/api/dokumente/${d.id}`}>{d.originalName}</a>
              {previewKind(d.contentType) ? (
                <>
                  {" "}
                  (<Link href={`/dokumente/${d.id}`}>Ansehen</Link>)
                </>
              ) : null}
              , {formatSize(d.sizeBytes)}, {formatDate(d.uploadedAt)}, {d.uploadedBy}
              {darfSchreiben ? <LoeschenFormular akteId={akte.id} dokumentId={d.id} /> : null}
            </li>
          ))}
        </ul>
      )}
      {darfSchreiben ? <DokumentFormular akteId={akte.id} kategorien={KATEGORIE_TITEL} /> : null}
      <h2 id="familie">Familie</h2>
      {familie.length === 0 ? (
        <p>Die Akte gehört keiner Familie an.</p>
      ) : (
        <ul>
          {familie.map((f) => (
            <li key={f.id}>
              {f.id === akte.id ? (
                <strong>
                  {f.internalNumber} {f.title}
                </strong>
              ) : (
                <Link href={`/akten/${f.id}`}>
                  {f.internalNumber} {f.title}
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {darfSchreiben ? <FamilieFormular akteId={akte.id} inFamilie={familie.length > 0} /> : null}
      {darfSchreiben ? (
        <>
          <h2 id="status">Status ändern</h2>
          <StatusFormular akteId={akte.id} status={akte.status} stati={STATUS_TITEL} />
          <h2 id="daten">Daten</h2>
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
