"use client";

import { MELDUNG } from "@/lib/auth/messages";

export default function GlobalFehlerseite({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="de">
      <body>
        <main>
          <p>{MELDUNG.dienstNichtVerfuegbar}</p>
          <button type="button" onClick={() => retry()}>
            Erneut versuchen
          </button>
        </main>
      </body>
    </html>
  );
}
