import { Badge, Karte, Seitenkopf } from "@/components/ui/seite";
import { ROLLEN_ADMIN, ROLLEN_TITEL } from "@/lib/auth/roles";
import { listUsers } from "@/lib/auth/users";
import { requireRole } from "../../_auth/require-role";
import Link from "next/link";
import {
  AnlegenFormular,
  DeaktivierenFormular,
  ReaktivierenFormular,
  RolleFormular,
  ZuruecksetzenFormular,
} from "./forms";

export default async function BenutzerSeite() {
  const actor = await requireRole(ROLLEN_ADMIN);
  const users = await listUsers(actor);
  return (
    <main id="inhalt" tabIndex={-1}>
      <Seitenkopf titel="Benutzer" untertitel="Konten, Rollen und Zugang verwalten." />
      <Karte titel="Benutzer anlegen" id="neu">
        <AnlegenFormular />
      </Karte>
      <h2>Alle Benutzer</h2>
      <div className="tabelle-rahmen">
        <table>
          <thead>
            <tr>
              <th scope="col">E-Mail-Adresse</th>
              <th scope="col">Status</th>
              <th scope="col">Rolle</th>
              <th scope="col">Konto</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.email}</td>
                <td>{u.active ? <Badge ton="erfolg">aktiv</Badge> : <Badge>deaktiviert</Badge>}</td>
                <td>
                  {u.active ? (
                    <RolleFormular benutzerId={u.id} rolle={u.role} />
                  ) : (
                    ROLLEN_TITEL[u.role]
                  )}
                </td>
                <td>
                  <div className="zeilen-aktionen umbrechen">
                    {u.active ? (
                      <DeaktivierenFormular benutzerId={u.id} eigenesKonto={u.id === actor.id} />
                    ) : (
                      <ReaktivierenFormular benutzerId={u.id} />
                    )}
                    {u.id === actor.id ? (
                      <Link href="/konto">Eigenes Passwort ändern</Link>
                    ) : (
                      <ZuruecksetzenFormular benutzerId={u.id} email={u.email} />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
