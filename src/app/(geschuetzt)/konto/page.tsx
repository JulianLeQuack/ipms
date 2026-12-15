import { Karte, Seitenkopf } from "@/components/ui/seite";
import { ROLLEN_ALLE, ROLLEN_TITEL } from "@/lib/auth/roles";
import { requireRole } from "../../_auth/require-role";
import { EigenesPasswortFormular } from "./form";

/** REQ-007: "Mein Konto" mit dem eigenen Passwortwechsel, für jede Rolle. */
export default async function KontoSeite() {
  const user = await requireRole(ROLLEN_ALLE);
  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf titel="Mein Konto" untertitel={`${user.email} · ${ROLLEN_TITEL[user.role]}`} />
      <Karte titel="Passwort ändern" id="passwort">
        <p className="gedaempft">
          Nach dem Ändern werden Sie auf allen anderen Geräten abgemeldet. Diese Sitzung bleibt
          bestehen.
        </p>
        <EigenesPasswortFormular />
      </Karte>
    </main>
  );
}
