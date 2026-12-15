import Link from "next/link";
import type { ReactNode } from "react";
import { Hauptnavigation, type NavEintrag } from "@/components/ui/hauptnavigation";
import { UngespeichertWaechter } from "@/components/ui/ungespeichert";
import { APP_NAME } from "@/lib/app";
import { ROLLEN_ALLE, ROLLEN_TITEL } from "@/lib/auth/roles";
import { abmelden } from "../_auth/abmelden";
import { requireRole } from "../_auth/require-role";

export default async function GeschuetztLayout({ children }: { children: ReactNode }) {
  const user = await requireRole(ROLLEN_ALLE);
  const eintraege: NavEintrag[] = [
    { href: "/", titel: "Start" },
    { href: "/akten", titel: "Akten" },
    { href: "/fristen", titel: "Fristen" },
    { href: "/beteiligte", titel: "Beteiligte" },
    ...(user.role === "admin"
      ? [
          { href: "/benutzer", titel: "Benutzer" },
          { href: "/protokoll", titel: "Protokoll" },
        ]
      : []),
  ];
  return (
    <>
      <header className="app-kopf">
        <div className="app-kopf-innen">
          <Link href="/" className="marke">
            <span className="marke-zeichen" aria-hidden="true">
              IP
            </span>
            <span>{APP_NAME}</span>
          </Link>
          <Hauptnavigation eintraege={eintraege} />
          <div className="konto">
            <span className="konto-name">
              <span>{user.email}</span>
              <span className="konto-rolle">{ROLLEN_TITEL[user.role]}</span>
            </span>
            <Link href="/konto" className="konto-link">
              Mein Konto
            </Link>
            <form action={abmelden}>
              <button type="submit">Abmelden</button>
            </form>
          </div>
        </div>
      </header>
      <UngespeichertWaechter />
      {children}
    </>
  );
}
