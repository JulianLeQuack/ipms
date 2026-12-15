"use client";

import { useActionState, useState } from "react";
import { Bestaetigung } from "@/components/ui/bestaetigung";
import { Auswahl, Feld } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Meldung } from "@/components/ui/meldung";
import { dokumentHochladen, dokumentLoeschen, type DokumentZustand } from "./dokumente-actions";

const MAX_BYTES = 25 * 1024 * 1024;
const MELDUNG_ZU_GROSS = "Die Datei ist größer als 25 MB.";

export function DokumentFormular({
  akteId,
  kategorien,
}: {
  akteId: number;
  kategorien: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState<DokumentZustand, FormData>(
    dokumentHochladen,
    {},
  );
  const [lokal, setLokal] = useState<string | undefined>();
  const werte = state.werte ?? {};
  const felder = state.felder ?? {};
  const dateiFehler = lokal ?? felder.file;
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <input type="hidden" name="akteId" value={akteId} />
      <Feld
        label="Datei (PDF, Word, Excel, Bild oder Text, höchstens 25 MB)"
        name="datei"
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.txt"
        hinweis={
          state.felder || state.fehler
            ? "Nach einem Fehler bitte die Datei erneut wählen. Titel und Kategorie bleiben erhalten."
            : undefined
        }
        fehler={dateiFehler}
        onChange={(e) => {
          const datei = e.currentTarget.files?.[0];
          if (datei && datei.size > MAX_BYTES) {
            e.currentTarget.value = "";
            setLokal(MELDUNG_ZU_GROSS);
            return;
          }
          setLokal(undefined);
          // Titel aus dem Dateinamen vorbelegen, ohne Eingaben zu überschreiben (REQ-050, 10)
          const titel = e.currentTarget.form?.elements.namedItem("titel");
          if (datei && titel instanceof HTMLInputElement && titel.value.trim() === "") {
            titel.value = datei.name.replace(/\.[^.]*$/, "").slice(0, 200);
          }
        }}
      />
      <Feld
        label="Titel"
        name="titel"
        type="text"
        defaultValue={werte.title ?? ""}
        fehler={felder.title}
      />
      <Auswahl
        label="Kategorie"
        name="kategorie"
        key={werte.category ?? "filing"} // React übernimmt ein geändertes defaultValue von select nicht
        defaultValue={werte.category ?? "filing"}
        fehler={felder.category}
      >
        {Object.entries(kategorien).map(([code, titel]) => (
          <option key={code} value={code}>
            {titel}
          </option>
        ))}
      </Auswahl>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
      {state.gespeichert ? <Meldung art="erfolg">Dokument gespeichert.</Meldung> : null}
      <button type="submit" disabled={pending}>
        Dokument hochladen
      </button>
    </form>
  );
}

export function LoeschenFormular({ akteId, dokumentId }: { akteId: number; dokumentId: number }) {
  const [state, formAction, pending] = useActionState<DokumentZustand, FormData>(
    dokumentLoeschen,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="dokumentId" value={dokumentId} />
      <Bestaetigung
        label="Dokument löschen"
        frage="Dokument endgültig löschen?"
        pending={pending}
      />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}
