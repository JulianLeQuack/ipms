import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { listCaseParties } from "@/lib/cases/case-parties";
import { formatSize, listCaseDocuments } from "@/lib/documents/documents";
import { KATEGORIE_TITEL, previewKind } from "@/lib/documents/validation";
import { listCaseDeadlines } from "@/lib/deadlines/deadlines";
import { ART_TITEL } from "@/lib/deadlines/validation";
import { listFamily } from "@/lib/cases/families";
import { getCase } from "@/lib/cases/cases";
import { ROLLE_TITEL, STATUS_TITEL, TYP_TITEL, formatDate } from "@/lib/cases/validation";
import { officeName, officeOptions } from "@/lib/cases/offices";
import { searchParties } from "@/lib/parties/parties";
import { Badge, Karte, Seitenkopf } from "@/components/ui/seite";
import { AktenStatus } from "@/components/ui/status";
import { requireRole } from "../../../_auth/require-role";
import { DokumentFormular, LoeschenFormular } from "../dokumente-forms";
import { ErledigenFormular, FristFormular, StornierenFormular } from "../fristen-forms";
import {
  AendernFormular,
  BeteiligterHinzufuegenFormular,
  EntfernenFormular,
  FamilieFormular,
  StatusFormular,
} from "../forms";

const BEREICHE = ["uebersicht", "beteiligte", "fristen", "dokumente", "familie", "daten"] as const;
type Bereich = (typeof BEREICHE)[number];

type Frist = Awaited<ReturnType<typeof listCaseDeadlines>>[number];

/** Gewählter Reiter aus der Adresse; Unbekanntes und „daten“ ohne Schreibrecht zeigen die Übersicht (REQ-138, 4). */
function bereichAus(wert: unknown, darfSchreiben: boolean): Bereich {
  const b = BEREICHE.find((x) => x === wert) ?? "uebersicht";
  return b === "daten" && !darfSchreiben ? "uebersicht" : b;
}

function gebuehr(f: Frist): string {
  if (f.kind !== "annual_fee" || f.amount === null || f.currency === null) return "";
  const betrag = Number(f.amount).toLocaleString("de-DE", {
    style: "currency",
    currency: f.currency,
  });
  return `Gebührenjahr ${f.feeYear}, ${betrag}`;
}

function Faelligkeit({ f }: { f: Frist }) {
  return (
    <span className="faellig">
      <span className="mono">{formatDate(f.dueDate)}</span>
      {f.overdue ? <Badge ton="fehler">überfällig</Badge> : null}
    </span>
  );
}

export default async function AktePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ bereich?: string | string[] }>;
}) {
  const user = await requireRole(ROLLEN_ALLE);
  const { id } = await params;
  const akte = await getCase(user, /^[0-9]{1,10}$/.test(id) ? Number(id) : null);
  if (!akte) notFound();
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const bereich = bereichAus((await searchParams).bereich, darfSchreiben);
  const [beteiligte, familie, fristen, dokumente] = await Promise.all([
    listCaseParties(user, akte.id),
    listFamily(user, akte.id),
    listCaseDeadlines(user, akte.id),
    listCaseDocuments(user, akte.id),
  ]);
  const auswahl = darfSchreiben && bereich === "beteiligte" ? await searchParties(user, "") : [];
  const werte = {
    ...akte,
    filingDate: formatDate(akte.filingDate),
    publicationDate: formatDate(akte.publicationDate),
    grantDate: formatDate(akte.grantDate),
  };
  const offen = fristen.filter((f) => f.status === "open");

  const reiter: { b: Bereich; titel: string; anzahl?: number }[] = [
    { b: "uebersicht", titel: "Übersicht" },
    { b: "beteiligte", titel: "Beteiligte", anzahl: beteiligte.length },
    { b: "fristen", titel: "Fristen", anzahl: fristen.length },
    { b: "dokumente", titel: "Dokumente", anzahl: dokumente.length },
    { b: "familie", titel: "Familie", anzahl: familie.length },
    ...(darfSchreiben ? [{ b: "daten" as const, titel: "Daten bearbeiten" }] : []),
  ];

  let inhalt: ReactNode;
  switch (bereich) {
    case "beteiligte":
      inhalt = (
        <>
          <Karte titel="Beteiligte" id="beteiligte">
            {beteiligte.length === 0 ? (
              <p className="leerzustand">Keine Beteiligten verknüpft.</p>
            ) : (
              <ul className="liste">
                {beteiligte.map((b) => (
                  <li key={b.id}>
                    <span>
                      <Badge ton="info">{ROLLE_TITEL[b.role]}</Badge>{" "}
                      <Link href={`/beteiligte/${b.partyId}`}>{b.partyName}</Link>
                    </span>
                    {darfSchreiben ? (
                      <EntfernenFormular akteId={akte.id} verknuepfungId={b.id} />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Karte>
          {darfSchreiben ? (
            <Karte titel="Beteiligten verknüpfen" id="verknuepfen">
              {auswahl.length > 0 ? (
                <BeteiligterHinzufuegenFormular
                  akteId={akte.id}
                  beteiligte={auswahl}
                  rollen={ROLLE_TITEL}
                />
              ) : (
                <p className="leerzustand">
                  Noch keine Beteiligten angelegt.{" "}
                  <Link href="/beteiligte#neu">Beteiligten anlegen</Link>
                </p>
              )}
            </Karte>
          ) : null}
        </>
      );
      break;
    case "fristen":
      inhalt = (
        <>
          <Karte titel="Fristen" id="fristen">
            {fristen.length === 0 ? (
              <p className="leerzustand">Keine Fristen erfasst.</p>
            ) : (
              <div className="tabelle-rahmen">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Fällig</th>
                      <th scope="col">Art</th>
                      <th scope="col">Beschreibung</th>
                      <th scope="col">Stand</th>
                      {darfSchreiben ? <th scope="col">Aktion</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {fristen.map((f) => (
                      <tr key={f.id} className={f.status === "cancelled" ? "storniert" : undefined}>
                        <td>
                          <Faelligkeit f={f} />
                        </td>
                        <td>{ART_TITEL[f.kind]}</td>
                        <td>
                          {f.description ?? ""}
                          {f.description && gebuehr(f) ? " · " : ""}
                          {gebuehr(f)}
                        </td>
                        <td>
                          {f.status === "done" ? (
                            <span className="gedaempft">
                              erledigt am {formatDate(f.doneDate)} von {f.doneBy ?? "–"}
                            </span>
                          ) : f.status === "cancelled" ? (
                            <span className="gedaempft">
                              <Badge>storniert</Badge> am {formatDate(f.cancelledDate)} von{" "}
                              {f.cancelledBy ?? "–"}: {f.cancelReason}
                            </span>
                          ) : (
                            "offen"
                          )}
                        </td>
                        {darfSchreiben ? (
                          <td>
                            {f.status === "open" ? (
                              <div className="zeilen-aktionen">
                                <ErledigenFormular akteId={akte.id} fristId={f.id} />
                                <StornierenFormular akteId={akte.id} fristId={f.id} />
                              </div>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Karte>
          {darfSchreiben ? (
            <Karte titel="Frist anlegen" id="frist-neu">
              <FristFormular akteId={akte.id} arten={ART_TITEL} />
            </Karte>
          ) : null}
        </>
      );
      break;
    case "dokumente":
      inhalt = (
        <>
          <Karte titel="Dokumente" id="dokumente">
            {dokumente.length === 0 ? (
              <p className="leerzustand">Keine Dokumente vorhanden.</p>
            ) : (
              <div className="tabelle-rahmen">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Titel</th>
                      <th scope="col">Kategorie</th>
                      <th scope="col">Datei</th>
                      <th scope="col">Hochgeladen</th>
                      {darfSchreiben ? <th scope="col">Aktion</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {dokumente.map((d) => (
                      <tr key={d.id}>
                        <td>{d.title}</td>
                        <td>{KATEGORIE_TITEL[d.category]}</td>
                        <td>
                          <a href={`/api/dokumente/${d.id}`}>{d.originalName}</a>
                          {previewKind(d.contentType) ? (
                            <>
                              {" · "}
                              <Link href={`/dokumente/${d.id}`}>Ansehen</Link>
                            </>
                          ) : null}
                          <span className="gedaempft"> · {formatSize(d.sizeBytes)}</span>
                        </td>
                        <td>
                          <span className="mono">{formatDate(d.uploadedAt)}</span>{" "}
                          <span className="gedaempft">{d.uploadedBy}</span>
                        </td>
                        {darfSchreiben ? (
                          <td>
                            <LoeschenFormular akteId={akte.id} dokumentId={d.id} />
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Karte>
          {darfSchreiben ? (
            <Karte titel="Dokument hochladen" id="dokument-neu">
              <DokumentFormular akteId={akte.id} kategorien={KATEGORIE_TITEL} />
            </Karte>
          ) : null}
        </>
      );
      break;
    case "familie":
      inhalt = (
        <Karte titel="Familie" id="familie">
          {familie.length === 0 ? (
            <p className="leerzustand">Die Akte gehört keiner Familie an.</p>
          ) : (
            <ul className="liste">
              {familie.map((f) => (
                <li key={f.id}>
                  {f.id === akte.id ? (
                    <span>
                      <strong>
                        {f.internalNumber} {f.title}
                      </strong>{" "}
                      <Badge>diese Akte</Badge>
                    </span>
                  ) : (
                    <Link href={`/akten/${f.id}?bereich=familie`}>
                      {f.internalNumber} {f.title}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
          {darfSchreiben ? (
            <FamilieFormular akteId={akte.id} inFamilie={familie.length > 0} />
          ) : null}
        </Karte>
      );
      break;
    case "daten":
      inhalt = (
        <Karte titel="Daten bearbeiten" id="daten">
          <AendernFormular laender={officeOptions()} typen={TYP_TITEL} werte={werte} />
        </Karte>
      );
      break;
    default:
      inhalt = (
        <div className="raster-zwei">
          <Karte titel="Stammdaten" id="stammdaten">
            <dl className="daten">
              <dt>Typ</dt>
              <dd>{TYP_TITEL[akte.type]}</dd>
              <dt>Land/Amt</dt>
              <dd>{officeName(akte.country)}</dd>
              <dt>Amtliches Aktenzeichen</dt>
              <dd>{akte.officialNumber ?? "–"}</dd>
              <dt>Anmeldedatum</dt>
              <dd>{werte.filingDate || "–"}</dd>
              <dt>Veröffentlichungsdatum</dt>
              <dd>{werte.publicationDate || "–"}</dd>
              <dt>Erteilungsdatum</dt>
              <dd>{werte.grantDate || "–"}</dd>
            </dl>
          </Karte>
          <div>
            <Karte titel="Nächste Fristen" id="naechste-fristen">
              {offen.length === 0 ? (
                <p className="leerzustand">Keine offenen Fristen.</p>
              ) : (
                <ul className="liste">
                  {offen.slice(0, 3).map((f) => (
                    <li key={f.id}>
                      <Faelligkeit f={f} />
                      <span>
                        {ART_TITEL[f.kind]}
                        {f.description ? `: ${f.description}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p>
                <Link href={`/akten/${akte.id}?bereich=fristen`}>Alle Fristen dieser Akte</Link>
              </p>
            </Karte>
            {darfSchreiben ? (
              <Karte titel="Status ändern" id="status">
                <StatusFormular akteId={akte.id} status={akte.status} stati={STATUS_TITEL} />
              </Karte>
            ) : null}
          </div>
        </div>
      );
  }

  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf
        zurueck={{ href: "/akten", text: "Zurück zu den Akten" }}
        titel={
          <>
            <span className="mono">{akte.internalNumber}</span> {akte.title}
          </>
        }
        untertitel={
          <span>
            <AktenStatus status={akte.status} /> seit {formatDate(akte.statusDate)} ·{" "}
            {TYP_TITEL[akte.type]} · {officeName(akte.country)}
            {akte.officialNumber ? ` · ${akte.officialNumber}` : null}
          </span>
        }
      />
      <nav aria-label="Bereiche dieser Akte" className="reiter">
        {reiter.map((r) => (
          <Link
            key={r.b}
            href={r.b === "uebersicht" ? `/akten/${akte.id}` : `/akten/${akte.id}?bereich=${r.b}`}
            aria-current={r.b === bereich ? "true" : undefined}
          >
            {r.titel}
            {r.anzahl !== undefined ? (
              <>
                {" "}
                <span className="zaehler">{r.anzahl}</span>
              </>
            ) : null}
          </Link>
        ))}
      </nav>
      {inhalt}
    </main>
  );
}
