"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavEintrag = { href: string; titel: string };

/** Ist `href` die aktuelle Seite oder ein Bereich darüber (z. B. /akten für /akten/12)? */
export function istAktiv(pfad: string, href: string): boolean {
  if (href === "/") return pfad === "/";
  return pfad === href || pfad.startsWith(`${href}/`);
}

/** Hauptnavigation; die aktuelle Seite trägt aria-current="page" (REQ-133, 6). */
export function Hauptnavigation({ eintraege }: { eintraege: NavEintrag[] }) {
  const pfad = usePathname();
  return (
    <nav aria-label="Hauptnavigation" className="hauptnavigation">
      {eintraege.map((e) => (
        <Link key={e.href} href={e.href} aria-current={istAktiv(pfad, e.href) ? "page" : undefined}>
          {e.titel}
        </Link>
      ))}
    </nav>
  );
}
