import { redirect } from "next/navigation";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { abmelden } from "../_auth/abmelden";
import { requireRole } from "../_auth/require-role";
import { ZugangsRahmen } from "@/components/ui/zugang";
import { PasswortFormular } from "./form";

// Nur für Benutzer mit ausstehendem Passwortwechsel (kein freiwilliger Wechsel, siehe Spec).
export default async function PasswortAendernSeite() {
  const user = await requireRole(ROLLEN_ALLE, { allowPendingPasswordChange: true });
  if (!user.mustChangePassword) redirect("/");
  return (
    <ZugangsRahmen titel="Passwort ändern">
      <p className="gedaempft">Bitte vergeben Sie ein neues Passwort, bevor Sie fortfahren.</p>
      <PasswortFormular />
      <form action={abmelden}>
        <button type="submit" className="knopf-sekundaer">
          Abmelden
        </button>
      </form>
    </ZugangsRahmen>
  );
}
