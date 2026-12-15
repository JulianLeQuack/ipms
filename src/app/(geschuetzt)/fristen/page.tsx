import Link from "next/link";
import { Auswahl, Feld } from "@/components/ui/feld";
import { Badge, Seitenkopf } from "@/components/ui/seite";
import { LeerZustand, Seitenleiste, Sortierkopf } from "@/components/ui/liste";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { formatDate } from "@/lib/cases/validation";
import { listDueDeadlinesPage, parseDueFilter } from "@/lib/deadlines/deadlines";
import { ART_TITEL } from "@/lib/deadlines/validation";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { requireRole } from "../../_auth/require-role";
import { ErledigenFormular } from "../akten/fristen-forms";

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function FristenPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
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
      <Seitenkopf
        titel="Fälligkeiten"
        untertitel="Überfällige und offene Fristen der nächsten 90 Tage."
      />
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
        <button type="submit">Filtern</button>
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
          <div className="tabelle-rahmen">
            <table>
              <thead>
                <tr>
                  {kopf("faellig", "Fällig am")}
                  {kopf("art", "Art")}
                  {kopf("akte", "Akte")}
                  {kopf("land", "Land")}
                  <th scope="col">Beschreibung</th>
                  {darfSchreiben ? <th scope="col">Aktion</th> : null}
                </tr>
              </thead>
              <tbody>
                {liste.zeilen.map((f) => (
                  <tr key={f.id}>
                    <td>
                      <span className="faellig">
                        {formatDate(f.dueDate)}
                        {f.overdue ? <Badge ton="fehler">überfällig</Badge> : null}
                      </span>
                    </td>
                    <td>
                      <Badge ton={f.kind === "annual_fee" ? "info" : "neutral"}>
                        {ART_TITEL[f.kind]}
                      </Badge>
                    </td>
                    <td>
                      <Link href={`/akten/${f.caseId}?bereich=fristen`}>
                        <span className="mono">{f.internalNumber}</span> {f.title}
                      </Link>
                    </td>
                    <td>{countryName(f.country)}</td>
                    <td>{f.description}</td>
                    {darfSchreiben ? (
                      <td>
                        <ErledigenFormular akteId={f.caseId} fristId={f.id} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
