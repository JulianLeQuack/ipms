// Sofortiger Ladezustand beim Seitenwechsel (REQ-133, 3).
export default function Laden() {
  return (
    <main id="inhalt" tabIndex={-1}>
      <p role="status" className="laden">
        Wird geladen …
      </p>
    </main>
  );
}
