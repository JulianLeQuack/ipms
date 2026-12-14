import Link from "next/link";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { countryName, countryOptions } from "@/lib/parties/countries";
import { MELDUNG_BETEILIGTE } from "@/lib/parties/messages";
import { searchParties } from "@/lib/parties/parties";
import { ART_TITEL } from "@/lib/parties/validation";
import { requireRole } from "../../_auth/require-role";
import { AnlegenFormular } from "./forms";

type Params = Record<string, string | string[] | undefined>;

export default async function BeteiligtePage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireRole(ROLLEN_ALLE);
  const params = await searchParams;
  const suche = typeof params.suche === "string" ? params.suche : "";
  const treffer = await searchParties(user, suche);
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  return (
    <main>
      <h1>Beteiligte</h1>
      <form method="get" role="search">
        <label>
          Suche nach Name
          <br />
          <input name="suche" type="search" defaultValue={suche} />
        </label>{" "}
        <button type="submit">Suchen</button>
      </form>
      {treffer.length === 0 ? (
        <p>{MELDUNG_BETEILIGTE.keineTreffer}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Art</th>
              <th>Land</th>
              <th>E-Mail-Adresse</th>
            </tr>
          </thead>
          <tbody>
            {treffer.map((p) => (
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
      )}
      {darfSchreiben ? (
        <>
          <h2>Beteiligten anlegen</h2>
          <AnlegenFormular laender={countryOptions()} />
        </>
      ) : null}
    </main>
  );
}
