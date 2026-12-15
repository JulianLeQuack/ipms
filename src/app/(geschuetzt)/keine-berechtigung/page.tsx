import Link from "next/link";
import { Seitenkopf } from "@/components/ui/seite";
import { MELDUNG } from "@/lib/auth/messages";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { requireRole } from "../../_auth/require-role";

export default async function KeineBerechtigungSeite() {
  await requireRole(ROLLEN_ALLE);
  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf titel="Zugriff nicht erlaubt" />
      <p className="meldung meldung-fehler">{MELDUNG.keineBerechtigung}</p>
      <p>
        <Link href="/">Zur Startseite</Link>
      </p>
    </main>
  );
}
