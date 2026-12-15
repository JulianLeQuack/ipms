import { ROLLEN_ADMIN } from "@/lib/auth/roles";
import { listUsers } from "@/lib/auth/users";
import { requireRole } from "../../_auth/require-role";
import { AnlegenFormular, DeaktivierenFormular, RolleFormular } from "./forms";

export default async function BenutzerSeite() {
  const actor = await requireRole(ROLLEN_ADMIN);
  const users = await listUsers(actor);
  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>Benutzer</h1>
      <h2>Benutzer anlegen</h2>
      <AnlegenFormular />
      <h2>Alle Benutzer</h2>
      <table>
        <thead>
          <tr>
            <th>E-Mail-Adresse</th>
            <th>Status</th>
            <th>Rolle</th>
            <th>Konto</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.email}</td>
              <td>{u.active ? "aktiv" : "deaktiviert"}</td>
              <td>{u.active ? <RolleFormular benutzerId={u.id} rolle={u.role} /> : u.role}</td>
              <td>
                {u.active ? (
                  <DeaktivierenFormular benutzerId={u.id} eigenesKonto={u.id === actor.id} />
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
