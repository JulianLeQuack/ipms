import { APP_NAME } from "@/lib/app";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { requireRole } from "../_auth/require-role";

export default async function Home() {
  await requireRole(ROLLEN_ALLE);
  return (
    <main>
      <h1>{APP_NAME}</h1>
      <p>IP-Management-System</p>
    </main>
  );
}
