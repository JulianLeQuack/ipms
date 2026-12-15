import Link from "next/link";
import { Auswahl, Feld } from "@/components/ui/feld";
import { LeerZustand, Seitenleiste, Sortierkopf } from "@/components/ui/liste";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { formatDate } from "@/lib/cases/validation";
import { listDueDeadlinesPage, parseDueFilter } from "@/lib/deadlines/deadlines";
import { ART_TITEL } from "@/lib/deadlines/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { requireRole } from "../../_auth/require-role";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function FristenPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const params = await searchParams;
  const raw = { kind: one(params.art), country: one(params.land), case: one(params.akte) };
  const filter = parseDueFilter(raw);
  const liste = await listDueDeadlinesPage(user, raw, {
    seite: one(params.seite),
    sortierung: one(params.sortierung),
    richtung: one(params.richtung),
  });
  const parameter = {
    art: filter.kind ?? "",
    land: filter.country ?? "",
    akte: filter.text,
    sortierung: one(params.sortierung),
    richtung: one(params.richtung),
  };
  const kopf = (spalte: string, titel: string) => (
    <Sortierkopf
      spalte={spalte}
      titel={titel}
      basis="/fristen"
      parameter={parameter}
      sortierung={liste.sortierung}
    />
  );
  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>Fälligkeiten</h1>
      <p>Überfällige und offene Fristen der nächsten 90 Tage.</p>
      <form method="get" role="search" className="filterleiste">
        <Auswahl label="Art" name="art" defaultValue={filter.kind ?? ""}>
          <option value="">alle</option>
          {Object.entries(ART_TITEL).map(([code, titel]) => (
            <option key={code} value={code}>
              {titel}
            </option>
          ))}
        </Auswahl>
        <Auswahl label="Land" name="land" defaultValue={filter.country ?? ""}>
          <option value="">alle</option>
          {countryOptions().map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </Auswahl>
        <Feld
          label="Akte (Nummer oder Titel)"
          name="akte"
          type="search"
          defaultValue={filter.text}
        />
        <input type="hidden" name="sortierung" value={parameter.sortierung} />
        <input type="hidden" name="richtung" value={parameter.richtung} />
        <div className="feld">
          <button type="submit">Filtern</button>
        </div>
      </form>
      {liste.zeilen.length === 0 ? (
        <LeerZustand
          hinweis={
            filter.kind || filter.country || filter.text
              ? "Bitte den Filter ändern."
              : "Es sind keine überfälligen oder in 90 Tagen fälligen Fristen offen."
          }
        >
          Keine Fristen gefunden.
        </LeerZustand>
      ) : (
        <>
          <table>
            <thead>
              <tr>
                {kopf("faellig", "Fällig am")}
                {kopf("art", "Art")}
                {kopf("akte", "Akte")}
                {kopf("land", "Land")}
                <th scope="col">Beschreibung</th>
              </tr>
            </thead>
            <tbody>
              {liste.zeilen.map((f) => (
                <tr key={f.id}>
                  <td>
                    {formatDate(f.dueDate)}
                    {f.overdue ? <strong> (überfällig)</strong> : null}
                  </td>
                  <td>{ART_TITEL[f.kind]}</td>
                  <td>
                    <Link href={`/akten/${f.caseId}`}>
                      {f.internalNumber} {f.title}
                    </Link>
                  </td>
                  <td>{countryName(f.country)}</td>
                  <td>{f.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Seitenleiste
            basis="/fristen"
            parameter={parameter}
            seite={liste.seite}
            seitenzahl={liste.seitenzahl}
            gesamt={liste.gesamt}
          />
        </>
      )}
    </main>
  );
}
