import Link from "next/link";

/** Deutscher Hinweis für unbekannte Seiten und Datensätze (REQ-133, 5). */
export function NichtGefunden() {
  return (
    <main id="inhalt" tabIndex={-1}>
      <h1>Seite nicht gefunden</h1>
      <p>Die aufgerufene Seite oder der Eintrag existiert nicht (mehr).</p>
      <p>
        <Link href="/">Zur Startseite</Link>
      </p>
    </main>
  );
}
