import Link from "next/link";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { Auswahl, Feld } from "@/components/ui/feld";
import { LeerZustand, Seitenleiste, Sortierkopf } from "@/components/ui/liste";
import { searchCasesPage } from "@/lib/cases/cases";
import { MELDUNG_AKTEN } from "@/lib/cases/messages";
import { STATUS_TITEL, TYP_TITEL } from "@/lib/cases/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { requireRole } from "../../_auth/require-role";
import { AnlegenFormular } from "./forms";

type Params = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function AktenPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const params = await searchParams;
  const filter = {
    text: one(params.suche),
    type: one(params.typ),
    country: one(params.land),
    status: one(params.status),
  };
  const liste = await searchCasesPage(user, filter, {
    seite: one(params.seite),
    sortierung: one(params.sortierung),
    richtung: one(params.richtung),
  });
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const laender = countryOptions();
  const parameter = {
    suche: filter.text,
    typ: filter.type,
    land: filter.country,
    status: filter.status,
    sortierung: one(params.sortierung),
    richtung: one(params.richtung),
  };
  const kopf = (spalte: string, titel: string) => (
    <Sortierkopf
      spalte={spalte}
      titel={titel}
      basis="/akten"
      parameter={parameter}
      sortierung={liste.sortierung}
    />
  );
  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>Akten</h1>
      {darfSchreiben ? (
        <p>
          <a href="#neu" className="knopf-link">
            Neue Akte anlegen
          </a>
        </p>
      ) : null}
      <form method="get" role="search" className="filterleiste">
        <Feld
          label="Suche (Titel, Nummer, Aktenzeichen)"
          name="suche"
          type="search"
          defaultValue={filter.text}
        />
        <Auswahl label="Typ" name="typ" defaultValue={filter.type}>
          <option value="">alle</option>
          {Object.entries(TYP_TITEL).map(([code, titel]) => (
            <option key={code} value={code}>
              {titel}
            </option>
          ))}
        </Auswahl>
        <Auswahl label="Land" name="land" defaultValue={filter.country}>
          <option value="">alle</option>
          {laender.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </Auswahl>
        <Auswahl label="Status" name="status" defaultValue={filter.status}>
          <option value="">alle</option>
          {Object.entries(STATUS_TITEL).map(([code, titel]) => (
            <option key={code} value={code}>
              {titel}
            </option>
          ))}
        </Auswahl>
        <input type="hidden" name="sortierung" value={parameter.sortierung} />
        <input type="hidden" name="richtung" value={parameter.richtung} />
        <div className="feld">
          <button type="submit">Suchen</button>
        </div>
      </form>
      {liste.zeilen.length === 0 ? (
        <LeerZustand
          hinweis={
            filter.text || filter.type || filter.country || filter.status
              ? "Bitte Suche oder Filter ändern."
              : darfSchreiben
                ? "Legen Sie unten die erste Akte an."
                : undefined
          }
        >
          {MELDUNG_AKTEN.keineTreffer}
        </LeerZustand>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                {kopf("nummer", "Nummer")}
                {kopf("titel", "Titel")}
                {kopf("typ", "Typ")}
                {kopf("land", "Land")}
                {kopf("aktenzeichen", "Aktenzeichen")}
                {kopf("status", "Status")}
              </tr>
            </thead>
            <tbody>
              {liste.zeilen.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/akten/${c.id}`}>{c.internalNumber}</Link>
                  </td>
                  <td>{c.title}</td>
                  <td>{TYP_TITEL[c.type]}</td>
                  <td>{countryName(c.country)}</td>
                  <td>{c.officialNumber ?? ""}</td>
                  <td>{STATUS_TITEL[c.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Seitenleiste
            basis="/akten"
            parameter={parameter}
            seite={liste.seite}
            seitenzahl={liste.seitenzahl}
            gesamt={liste.gesamt}
          />
        </>
      )}
      {darfSchreiben ? (
        <>
          <h2 id="neu">Akte anlegen</h2>
          <AnlegenFormular laender={laender} typen={TYP_TITEL} />
        </>
      ) : null}
    </main>
  );
}
