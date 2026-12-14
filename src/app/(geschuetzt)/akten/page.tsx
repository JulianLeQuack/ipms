import Link from "next/link";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { searchCases } from "@/lib/cases/cases";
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
  const treffer = await searchCases(user, filter);
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const laender = countryOptions();
  return (
    <main>
      <h1>Akten</h1>
      <form method="get" role="search">
        <label>
          Suche (Titel, Nummer, Aktenzeichen)
          <br />
          <input name="suche" type="search" defaultValue={filter.text} />
        </label>{" "}
        <label>
          Typ
          <br />
          <select name="typ" defaultValue={filter.type}>
            <option value="">alle</option>
            {Object.entries(TYP_TITEL).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          Land
          <br />
          <select name="land" defaultValue={filter.country}>
            <option value="">alle</option>
            {laender.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          Status
          <br />
          <select name="status" defaultValue={filter.status}>
            <option value="">alle</option>
            {Object.entries(STATUS_TITEL).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>{" "}
        <button type="submit">Suchen</button>
      </form>
      {treffer.length === 0 ? (
        <p>{MELDUNG_AKTEN.keineTreffer}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Nummer</th>
              <th>Titel</th>
              <th>Typ</th>
              <th>Land</th>
              <th>Aktenzeichen</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {treffer.map((c) => (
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
      )}
      {darfSchreiben ? (
        <>
          <h2>Akte anlegen</h2>
          <AnlegenFormular laender={laender} typen={TYP_TITEL} />
        </>
      ) : null}
    </main>
  );
}
