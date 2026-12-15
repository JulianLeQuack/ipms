import Link from "next/link";
import type { ReactNode } from "react";

/** Seitentitel mit optionaler Unterzeile, Rückweg und Aktionen rechts (REQ-133, 1). */
export function Seitenkopf({
  titel,
  untertitel,
  zurueck,
  aktionen,
}: {
  titel: ReactNode;
  untertitel?: ReactNode;
  zurueck?: { href: string; text: string };
  aktionen?: ReactNode;
}) {
  return (
    <>
      {zurueck ? (
        <Link href={zurueck.href} className="zurueck">
          {zurueck.text}
        </Link>
      ) : null}
      <div className="seitenkopf">
        <div className="seitenkopf-text">
          <h1>{titel}</h1>
          {untertitel ? <p>{untertitel}</p> : null}
        </div>
        {aktionen ? <div className="seitenkopf-aktionen">{aktionen}</div> : null}
      </div>
    </>
  );
}

/** Weiße Fläche für zusammengehörige Inhalte, etwa ein Formular (REQ-133, 1). */
export function Karte({
  titel,
  id,
  children,
}: {
  titel?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section className="karte" aria-labelledby={titel && id ? id : undefined}>
      {titel ? <h2 id={id}>{titel}</h2> : null}
      {children}
    </section>
  );
}

export type Ton = "neutral" | "info" | "erfolg" | "warnung" | "fehler";

/** Farbige Kennzeichnung, immer mit Text (Farbe allein trägt keine Information). */
export function Badge({ ton = "neutral", children }: { ton?: Ton; children: ReactNode }) {
  return <span className={ton === "neutral" ? "badge" : `badge badge-${ton}`}>{children}</span>;
}
