import { parseCursor, parseProtokollFilter } from "@/lib/audit/filter";
import { listAuditEntries } from "@/lib/audit/read";
import { OBJEKTTYP_TITEL } from "@/lib/audit/record";
import { ROLLEN_ADMIN } from "@/lib/auth/roles";
import { listUsers } from "@/lib/auth/users";
import { Auswahl, Feld } from "@/components/ui/feld";
import { Seitenkopf } from "@/components/ui/seite";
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
      <Seitenkopf titel="Protokoll" untertitel="Alle Änderungen und Anmeldungen, neueste zuerst." />
      <form method="get" key={JSON.stringify(parsed.roh)} className="filterleiste">
        <Auswahl label="Benutzer" name="benutzer" defaultValue={parsed.roh.benutzer}>
          <option value="">Alle</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>
              {u.email}
              {u.active ? "" : " (deaktiviert)"}
            </option>
          ))}
        </Auswahl>
        <Auswahl label="Betroffenes Konto" name="konto" defaultValue={parsed.roh.konto}>
          <option value="">Alle</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>
              {u.email}
              {u.active ? "" : " (deaktiviert)"}
            </option>
          ))}
        </Auswahl>
        <Auswahl label="Objekttyp" name="typ" defaultValue={parsed.roh.typ}>
          <option value="">Alle</option>
          {Object.entries(OBJEKTTYP_TITEL).map(([code, titel]) => (
            <option key={code} value={code}>
              {titel}
            </option>
          ))}
        </Auswahl>
        <Feld
          label="Von"
          name="von"
          type="text"
          inputMode="numeric"
          placeholder="TT.MM.JJJJ"
          defaultValue={parsed.roh.von}
        />
        <Feld
          label="Bis"
          name="bis"
          type="text"
          inputMode="numeric"
          placeholder="TT.MM.JJJJ"
          defaultValue={parsed.roh.bis}
        />
        <button type="submit">Filtern</button>
        <a href="/protokoll" className="knopf-link knopf-sekundaer">
          Filter zurücksetzen
        </a>
      </form>
      {fehler.map((f) => (
        <p key={f} role="alert" className="meldung meldung-fehler">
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
