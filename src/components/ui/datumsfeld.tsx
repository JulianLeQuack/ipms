"use client";

import { useId, useRef } from "react";
import { deutschZuIso, isoZuDeutsch } from "./datum";

/**
 * Datumsfeld (REQ-131): Texteingabe im Format TT.MM.JJJJ per Tastatur, dazu ein Kalender
 * (natives Datumsfeld, ohne Zusatzbibliothek). Gesendet wird der Text; die Prüfung bleibt am Server.
 */
export function Datumsfeld({
  label,
  name,
  defaultValue = "",
  fehler,
  hinweis = "Format TT.MM.JJJJ",
}: {
  label: string;
  name: string;
  defaultValue?: string;
  fehler?: string;
  hinweis?: string;
}) {
  const id = useId();
  const text = useRef<HTMLInputElement>(null);
  const kalender = useRef<HTMLInputElement>(null);
  const ids = [hinweis ? `${id}-hinweis` : "", fehler ? `${id}-fehler` : ""].filter(Boolean);
  return (
    <div className="feld">
      <label htmlFor={id}>{label}</label>
      <div className="datumsfeld">
        <input
          id={id}
          ref={text}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="TT.MM.JJJJ"
          defaultValue={isoZuDeutsch(defaultValue)}
          aria-invalid={fehler ? true : undefined}
          aria-describedby={ids.length ? ids.join(" ") : undefined}
        />
        <button
          type="button"
          className="knopf-sekundaer"
          aria-label={`Kalender für ${label} öffnen`}
          onClick={() => {
            const k = kalender.current;
            if (!k) return;
            k.value = deutschZuIso(text.current?.value ?? "");
            k.showPicker?.();
          }}
          title="Kalender öffnen"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
          </svg>
        </button>
        <input
          ref={kalender}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          className="datumsfeld-kalender"
          onChange={(e) => {
            if (text.current) text.current.value = isoZuDeutsch(e.target.value);
          }}
        />
      </div>
      {hinweis ? (
        <p className="feld-hinweis" id={`${id}-hinweis`}>
          {hinweis}
        </p>
      ) : null}
      {fehler ? (
        <p className="feld-fehler" id={`${id}-fehler`} role="alert">
          {fehler}
        </p>
      ) : null}
    </div>
  );
}
