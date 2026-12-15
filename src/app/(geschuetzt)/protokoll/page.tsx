import { parseCursor, parseProtokollFilter } from "@/lib/audit/filter";
import { listAuditEntries } from "@/lib/audit/read";
import { OBJEKTTYP_TITEL } from "@/lib/audit/record";
import { ROLLEN_ADMIN } from "@/lib/auth/roles";
import { listUsers } from "@/lib/auth/users";
import { EintraegeTabelle } from "../../_audit/eintraege-tabelle";
import { requireRole } from "../../_auth/require-role";

type Params = Record<string, string | string[] | undefined>;

export default async function ProtokollSeite({ searchParams }: { searchParams: Promise<Params> }) {
  const actor = await requireRole(ROLLEN_ADMIN);
  const params = await searchParams;
  const parsed = parseProtokollFilter(params, Object.keys(OBJEKTTYP_TITEL));
  const nach = parseCursor(params.nach);
  const users = await listUsers(actor);

  let fehler: string[] = [];
  let eintraege = null;
  let weiter: string | null = null;
  if (parsed.ok) {
    const result = await listAuditEntries(actor, parsed.filter, nach);
    if (result.ok) {
      eintraege = result.seite.eintraege;
      weiter = result.seite.weiter;
    } else fehler = result.fehler;
  } else fehler = parsed.fehler;

  const link = (cursor: string | null): string => {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries(parsed.roh)) if (value !== "") q.set(key, value);
    if (cursor !== null) q.set("nach", cursor);
    const text = q.toString();
    return text === "" ? "/protokoll" : `/protokoll?${text}`;
  };

  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>Protokoll</h1>
      <form method="get" key={JSON.stringify(parsed.roh)}>
        <p>
          <label>
            Benutzer
            <br />
            <select name="benutzer" defaultValue={parsed.roh.benutzer}>
              <option value="">Alle</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.email}
                  {u.active ? "" : " (deaktiviert)"}
                </option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label>
            Betroffenes Konto
            <br />
            <select name="konto" defaultValue={parsed.roh.konto}>
              <option value="">Alle</option>
              {users.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {u.email}
                  {u.active ? "" : " (deaktiviert)"}
                </option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label>
            Objekttyp
            <br />
            <select name="typ" defaultValue={parsed.roh.typ}>
              <option value="">Alle</option>
              {Object.entries(OBJEKTTYP_TITEL).map(([code, titel]) => (
                <option key={code} value={code}>
                  {titel}
                </option>
              ))}
            </select>
          </label>
        </p>
        <p>
          <label>
            Von
            <br />
            <input name="von" type="text" placeholder="TT.MM.JJJJ" defaultValue={parsed.roh.von} />
          </label>
        </p>
        <p>
          <label>
            Bis
            <br />
            <input name="bis" type="text" placeholder="TT.MM.JJJJ" defaultValue={parsed.roh.bis} />
          </label>
        </p>
        <button type="submit">Filtern</button> <a href="/protokoll">Filter zurücksetzen</a>
      </form>
      {fehler.map((f) => (
        <p key={f} role="alert">
          {f}
        </p>
      ))}
      {eintraege !== null ? <EintraegeTabelle eintraege={eintraege} /> : null}
      {weiter !== null ? (
        <p>
          <a href={link(weiter)}>Ältere Einträge</a>
        </p>
      ) : null}
      {nach !== null ? (
        <p>
          <a href={link(null)}>Zu den neuesten Einträgen</a>
        </p>
      ) : null}
    </main>
  );
}
