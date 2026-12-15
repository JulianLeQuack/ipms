import Link from "next/link";
import { Feld } from "@/components/ui/feld";
import { Badge, Karte, Seitenkopf } from "@/components/ui/seite";
import { APP_NAME } from "@/lib/app";
import { ROLLEN_ALLE, ROLLEN_BEARBEITEN, authorize } from "@/lib/auth/roles";
import { formatDate } from "@/lib/cases/validation";
import { countReminders, listDueDeadlinesPage } from "@/lib/deadlines/deadlines";
import { ART_TITEL } from "@/lib/deadlines/validation";
import { requireRole } from "../_auth/require-role";

export default async function Home() {
  const user = await requireRole(ROLLEN_ALLE);
  const darfSchreiben = authorize(user, ROLLEN_BEARBEITEN).ok;
  const [{ overdue, soon }, faellig] = await Promise.all([
    countReminders(user),
    listDueDeadlinesPage(user, {}),
  ]);
  const naechste = faellig.zeilen.slice(0, 5);
  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf
        titel={APP_NAME}
        untertitel="IP-Management-System: Akten, Fristen und Jahresgebühren im Blick."
        aktionen={
          darfSchreiben ? (
            <>
              <Link href="/akten#neu" className="knopf-link">
                Neue Akte anlegen
              </Link>
              <Link href="/beteiligte#neu" className="knopf-link knopf-sekundaer">
                Neuen Beteiligten anlegen
              </Link>
            </>
          ) : null
        }
      />
      <form method="get" action="/akten" role="search" className="filterleiste" aria-label="Akten">
        <Feld label="Akte suchen (Titel, Nummer, Aktenzeichen)" name="suche" type="search" />
        <button type="submit">Suchen</button>
      </form>
      <section aria-labelledby="kennzahlen" className="kennzahlen">
        <h2 id="kennzahlen" className="nur-screenreader">
          Fristen in Zahlen
        </h2>
        <Link href="/fristen" className={overdue > 0 ? "kennzahl kennzahl-fehler" : "kennzahl"}>
          <span className="kennzahl-wert">{overdue}</span> überfällig
        </Link>
        <Link href="/fristen" className={soon > 0 ? "kennzahl kennzahl-warnung" : "kennzahl"}>
          <span className="kennzahl-wert">{soon}</span> in den nächsten 14 Tagen fällig
        </Link>
        <Link href="/fristen" className="kennzahl">
          <span className="kennzahl-wert">{faellig.gesamt}</span> offen in den nächsten 90 Tagen
        </Link>
      </section>
      <Karte titel="Nächste Fristen" id="naechste-fristen">
        {overdue + soon === 0 ? (
          <p>Keine Fristen überfällig oder in den nächsten 14 Tagen fällig.</p>
        ) : null}
        {naechste.length > 0 ? (
          <ul className="liste">
            {naechste.map((f) => (
              <li key={f.id}>
                <span className="faellig">
                  <span className="mono">{formatDate(f.dueDate)}</span>
                  {f.overdue ? <Badge ton="fehler">überfällig</Badge> : null}
                </span>
                <span>{ART_TITEL[f.kind]}</span>
                <Link href={`/akten/${f.caseId}?bereich=fristen`}>
                  <span className="mono">{f.internalNumber}</span> {f.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
        <p>
          <Link href="/fristen">Zur Fälligkeitsliste</Link>
        </p>
      </Karte>
    </main>
  );
}
