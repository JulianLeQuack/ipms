import Link from "next/link";
import type { ReactNode } from "react";
import { SEITENGROESSE, listenLink, type Sortierung } from "@/lib/listen";

type Parameter = Record<string, string>;

/** Spaltenkopf, der per Link sortiert; Wechsel der Sortierung springt zurück auf Seite 1 (REQ-134). */
export function Sortierkopf({
  spalte,
  titel,
  basis,
  parameter,
  sortierung,
}: {
  spalte: string;
  titel: string;
  basis: string;
  parameter: Parameter;
  sortierung: Sortierung;
}) {
  const aktiv = sortierung.schluessel === spalte;
  const naechste = aktiv && sortierung.richtung === "asc" ? "desc" : "asc";
  return (
    <th
      scope="col"
      aria-sort={aktiv ? (sortierung.richtung === "asc" ? "ascending" : "descending") : undefined}
    >
      <Link
        href={listenLink(basis, parameter, { sortierung: spalte, richtung: naechste, seite: "" })}
      >
        {titel}
        {aktiv ? (sortierung.richtung === "asc" ? " ▲" : " ▼") : null}
      </Link>
    </th>
  );
}

/** Seitennavigation mit Gesamtzahl; bei nur einer Seite nur die Zahl (REQ-134). */
export function Seitenleiste({
  basis,
  parameter,
  seite,
  seitenzahl,
  gesamt,
}: {
  basis: string;
  parameter: Parameter;
  seite: number;
  seitenzahl: number;
  gesamt: number;
}) {
  const von = gesamt === 0 ? 0 : (seite - 1) * SEITENGROESSE + 1;
  const bis = Math.min(gesamt, seite * SEITENGROESSE);
  const link = (nr: number) => listenLink(basis, parameter, { seite: nr === 1 ? "" : String(nr) });
  return (
    <nav className="seitenleiste" aria-label="Seiten">
      <span>
        {von}–{bis} von {gesamt}
      </span>
      {seitenzahl > 1 ? (
        <>
          {seite > 1 ? <Link href={link(seite - 1)}>Zurück</Link> : null}
          <span>
            Seite {seite} von {seitenzahl}
          </span>
          {seite < seitenzahl ? <Link href={link(seite + 1)}>Weiter</Link> : null}
        </>
      ) : null}
    </nav>
  );
}

/** Erklärender Leerzustand für Listen ohne Einträge (REQ-133, 2). */
export function LeerZustand({ children, hinweis }: { children: ReactNode; hinweis?: ReactNode }) {
  return (
    <div className="leerzustand">
      <p>{children}</p>
      {hinweis ? <p className="feld-hinweis">{hinweis}</p> : null}
    </div>
  );
}
