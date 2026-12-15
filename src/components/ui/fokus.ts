"use client";

import { useEffect, useRef } from "react";

/**
 * Setzt nach einem fehlgeschlagenen Absenden den Fokus auf das erste fehlerhafte Feld (REQ-132).
 * `zustand` ist der Rückgabewert der Formularaktion; jede neue Antwort löst die Prüfung aus.
 */
export function useFehlerFokus(zustand: unknown) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [zustand]);
  return form;
}
