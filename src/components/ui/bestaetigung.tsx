"use client";

import { useRef, useState } from "react";

/**
 * Knopf mit Rückfrage für Aktionen, die sich nicht rückgängig machen lassen (REQ-137).
 * Der erste Klick öffnet die Rückfrage; abgesendet wird erst mit „Bestätigen“.
 * Gehört in ein `<form>`; ohne JavaScript bleibt nur der Auslöser sichtbar.
 */
export function Bestaetigung({
  label,
  frage,
  pending,
  gefahr = true,
}: {
  label: string;
  frage: string;
  pending: boolean;
  gefahr?: boolean;
}) {
  const [offen, setOffen] = useState(false);
  const ausloeser = useRef<HTMLButtonElement>(null);
  if (!offen) {
    return (
      <button
        type="button"
        ref={ausloeser}
        className={gefahr ? "knopf-gefahr" : "knopf-sekundaer"}
        onClick={() => setOffen(true)}
      >
        {label}
      </button>
    );
  }
  return (
    <span className="rueckfrage" role="group" aria-label={label}>
      <span>{frage}</span>{" "}
      <button
        type="submit"
        className={gefahr ? "knopf-gefahr" : undefined}
        disabled={pending}
        autoFocus
      >
        Bestätigen
      </button>{" "}
      <button type="button" className="knopf-sekundaer" onClick={() => setOffen(false)}>
        Abbrechen
      </button>
    </span>
  );
}
