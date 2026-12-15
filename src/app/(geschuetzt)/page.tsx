import Link from "next/link";
import { APP_NAME } from "@/lib/app";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { countReminders } from "@/lib/deadlines/deadlines";
import { requireRole } from "../_auth/require-role";

export default async function Home() {
  const user = await requireRole(ROLLEN_ALLE);
  const { overdue, soon } = await countReminders(user);
  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>{APP_NAME}</h1>
      <p>IP-Management-System</p>
      <h2>Fristen</h2>
      {overdue + soon === 0 ? (
        <p>Keine Fristen überfällig oder in den nächsten 14 Tagen fällig.</p>
      ) : (
        <p>
          <strong>{overdue} überfällig</strong>, {soon} in den nächsten 14 Tagen fällig.{" "}
          <Link href="/fristen">Zur Fälligkeitsliste</Link>
        </p>
      )}
    </main>
  );
}
