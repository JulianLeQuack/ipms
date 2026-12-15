import Link from "next/link";
import type { ReactNode } from "react";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { abmelden } from "../_auth/abmelden";
import { UngespeichertWaechter } from "@/components/ui/ungespeichert";
import { requireRole } from "../_auth/require-role";

export default async function GeschuetztLayout({ children }: { children: ReactNode }) {
  const user = await requireRole(ROLLEN_ALLE);
  return (
    <>
      <header>
        <nav aria-label="Hauptnavigation">
          <Link href="/">Start</Link>
          <Link href="/akten">Akten</Link>
          <Link href="/fristen">Fristen</Link>
          <Link href="/beteiligte">Beteiligte</Link>
          {user.role === "admin" ? <Link href="/benutzer">Benutzer</Link> : null}
          {user.role === "admin" ? <Link href="/protokoll">Protokoll</Link> : null}
        </nav>
        <span>{user.email}</span>
        <form action={abmelden}>
          <button type="submit">Abmelden</button>
        </form>
      </header>
      <UngespeichertWaechter />
      {children}
    </>
  );
}
