import Link from "next/link";
import { Feld } from "@/components/ui/feld";
import { Karte, Seitenkopf } from "@/components/ui/seite";
import { LeerZustand, Seitenleiste, Sortierkopf } from "@/components/ui/liste";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { MELDUNG_BETEILIGTE } from "@/lib/parties/messages";
import { searchPartiesPage } from "@/lib/parties/parties";
import { ART_TITEL } from "@/lib/parties/validation";
import { requireRole } from "../../_auth/require-role";
import { AnlegenFormular } from "./forms";

type Params = Record<string, string | string[] | undefined>;

export default async function BeteiligtePage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const suche = one(params.suche);
  const liste = await searchPartiesPage(user, suche, {
    seite: one(params.seite),
    sortierung: one(params.sortierung),
    richtung: one(params.richtung),
  });
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const parameter = {
    suche,
    sortierung: one(params.sortierung),
    richtung: one(params.richtung),
  };
  const kopf = (spalte: string, titel: string) => (
    <Sortierkopf
      spalte={spalte}
      titel={titel}
      basis="/beteiligte"
      parameter={parameter}
      sortierung={liste.sortierung}
    />
  );
  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf
        titel="Beteiligte"
        untertitel="Anmelder, Erfinder, Vertreter und Mandanten."
        aktionen={
          darfSchreiben ? (
            <a href="#neu" className="knopf-link">
              Neuen Beteiligten anlegen
            </a>
          ) : null
        }
      />
      <form method="get" role="search" className="filterleiste">
        <Feld label="Suche nach Name" name="suche" type="search" defaultValue={suche} />
        <input type="hidden" name="sortierung" value={parameter.sortierung} />
        <input type="hidden" name="richtung" value={parameter.richtung} />
        <button type="submit">Suchen</button>
      </form>
      {liste.zeilen.length === 0 ? (
        <LeerZustand
          hinweis={
            suche
              ? "Bitte die Suche ändern."
              : darfSchreiben
                ? "Legen Sie unten den ersten Beteiligten an."
                : undefined
          }
        >
          {MELDUNG_BETEILIGTE.keineTreffer}
        </LeerZustand>
      ) : (
        <>
          <div className="tabelle-rahmen">
            <table>
              <thead>
                <tr>
                  {kopf("name", "Name")}
                  {kopf("art", "Art")}
                  {kopf("land", "Land")}
                  {kopf("email", "E-Mail-Adresse")}
                </tr>
              </thead>
              <tbody>
                {liste.zeilen.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/beteiligte/${p.id}`}>{p.name}</Link>
                    </td>
                    <td>{ART_TITEL[p.kind]}</td>
                    <td>{countryName(p.country)}</td>
                    <td>{p.email ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Seitenleiste
            basis="/beteiligte"
            parameter={parameter}
            seite={liste.seite}
            seitenzahl={liste.seitenzahl}
            gesamt={liste.gesamt}
          />
        </>
      )}
      {darfSchreiben ? (
        <Karte titel="Beteiligten anlegen" id="neu">
          <AnlegenFormular laender={countryOptions()} />
        </Karte>
      ) : null}
    </main>
  );
}
