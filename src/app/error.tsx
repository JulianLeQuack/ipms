"use client";

import { MELDUNG } from "@/lib/auth/messages";

// Keine technischen Details anzeigen (REQ-001, 8).
export default function Fehlerseite({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="inhalt" tabIndex={-1}>
      <p>{MELDUNG.dienstNichtVerfuegbar}</p>
      <button type="button" onClick={() => retry()}>
        Erneut versuchen
      </button>
    </main>
  );
}
