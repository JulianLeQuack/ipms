import { MELDUNG } from "@/lib/auth/messages";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { requireRole } from "../../_auth/require-role";

export default async function KeineBerechtigungSeite() {
  await requireRole(ROLLEN_ALLE);
  return (
    <main id="inhalt" tabIndex={-1}>
      <p>{MELDUNG.keineBerechtigung}</p>
    </main>
  );
}
