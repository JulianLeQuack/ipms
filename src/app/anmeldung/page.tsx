import { redirect } from "next/navigation";
import { checkAccess } from "@/lib/auth/access";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { readSessionToken } from "../_auth/cookie";
import { AnmeldeFormular } from "./form";

// Öffentlich (einzige Ausnahme der Prüfregel). Angemeldete werden weitergeleitet.
export default async function AnmeldungSeite() {
  const decision = await checkAccess(await readSessionToken(), new Date(), ROLLEN_ALLE, {
    allowPendingPasswordChange: true,
  });
  if (decision.ok) redirect(decision.user.mustChangePassword ? "/passwort-aendern" : "/");
  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>Anmelden</h1>
      <AnmeldeFormular />
    </main>
  );
}
