import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/app";

/** Rahmen für Anmeldung und Passwortwechsel: zentrierte Karte mit Marke (REQ-133, 1). */
export function ZugangsRahmen({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <div className="zugang">
      <main id="inhalt" tabIndex={-1}>
        <div className="karte">
          <p className="marke">
            <span className="marke-zeichen" aria-hidden="true">
              IP
            </span>
            {APP_NAME}
            <span className="gedaempft"> · IP-Management</span>
          </p>
          <h1>{titel}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
