"use client";

import { useEffect } from "react";

export const MELDUNG_UNGESPEICHERT =
  "Es gibt ungespeicherte Änderungen. Möchten Sie die Seite trotzdem verlassen?";

/**
 * Warnt vor dem Verlassen der Seite, solange ein Formular mit `data-ungespeichert` geändert,
 * aber nicht abgesendet wurde (REQ-133, 4). Gilt für Neuladen/Schließen (beforeunload) und
 * für Links innerhalb der Anwendung.
 */
export function UngespeichertWaechter() {
  useEffect(() => {
    const geaendert = new Set<HTMLFormElement>();
    const formVon = (ziel: EventTarget | null) =>
      ziel instanceof Element ? ziel.closest<HTMLFormElement>("form[data-ungespeichert]") : null;

    const beiEingabe = (e: Event) => {
      const form = formVon(e.target);
      if (form) geaendert.add(form);
    };
    const beiAbsenden = (e: Event) => {
      if (e.target instanceof HTMLFormElement) geaendert.delete(e.target);
    };
    const beiZuruecksetzen = (e: Event) => {
      if (e.target instanceof HTMLFormElement) geaendert.delete(e.target);
    };
    const beiVerlassen = (e: BeforeUnloadEvent) => {
      for (const f of [...geaendert]) if (!f.isConnected) geaendert.delete(f);
      if (geaendert.size === 0) return;
      e.preventDefault();
      e.returnValue = MELDUNG_UNGESPEICHERT;
    };
    const beiKlick = (e: MouseEvent) => {
      for (const f of [...geaendert]) if (!f.isConnected) geaendert.delete(f);
      if (geaendert.size === 0 || e.defaultPrevented) return;
      const link = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!link || link.getAttribute("target") === "_blank") return;
      if (link.getAttribute("href")?.startsWith("#")) return;
      if (!window.confirm(MELDUNG_UNGESPEICHERT)) {
        e.preventDefault();
        e.stopPropagation();
      } else {
        geaendert.clear();
      }
    };

    document.addEventListener("input", beiEingabe);
    document.addEventListener("submit", beiAbsenden);
    document.addEventListener("reset", beiZuruecksetzen);
    window.addEventListener("beforeunload", beiVerlassen);
    document.addEventListener("click", beiKlick, true);
    return () => {
      document.removeEventListener("input", beiEingabe);
      document.removeEventListener("submit", beiAbsenden);
      document.removeEventListener("reset", beiZuruecksetzen);
      window.removeEventListener("beforeunload", beiVerlassen);
      document.removeEventListener("click", beiKlick, true);
    };
  }, []);
  return null;
}
