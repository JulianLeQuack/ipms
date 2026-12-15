import Link from "next/link";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { formatDate } from "@/lib/cases/validation";
import { listDueDeadlines, parseDueFilter } from "@/lib/deadlines/deadlines";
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
  const fristen = await listDueDeadlines(user, raw);
  return (
    <main>
      <h1>Fälligkeiten</h1>
      <p>Überfällige und offene Fristen der nächsten 90 Tage.</p>
      <form method="get" role="search">
        <label>
          Art
          <br />
          <select name="art" defaultValue={filter.kind ?? ""}>
            <option value="">alle</option>
            {Object.entries(ART_TITEL).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          Land
          <br />
          <select name="land" defaultValue={filter.country ?? ""}>
            <option value="">alle</option>
            {countryOptions().map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>{" "}
        <label>
          Akte (Nummer oder Titel)
          <br />
          <input name="akte" type="search" defaultValue={filter.text} />
        </label>{" "}
        <button type="submit">Filtern</button>
      </form>
      {fristen.length === 0 ? (
        <p>Keine Fristen gefunden.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Fällig am</th>
              <th>Art</th>
              <th>Akte</th>
              <th>Land</th>
              <th>Beschreibung</th>
            </tr>
          </thead>
          <tbody>
            {fristen.map((f) => (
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
      )}
    </main>
  );
}
