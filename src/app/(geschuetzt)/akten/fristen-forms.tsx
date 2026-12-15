"use client";

import { useActionState } from "react";
import { Datumsfeld } from "@/components/ui/datumsfeld";
import { Auswahl, Feld } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Bestaetigung } from "@/components/ui/bestaetigung";
import { Meldung } from "@/components/ui/meldung";
import { fristAnlegen, fristErledigen, type FristZustand } from "./fristen-actions";

type Titel = Record<string, string>;

export function FristFormular({ akteId, arten }: { akteId: number; arten: Titel }) {
  const [state, formAction, pending] = useActionState<FristZustand, FormData>(fristAnlegen, {});
  const ref = useFehlerFokus(state);
  const werte = state.werte ?? {};
  const felder = state.felder ?? {};
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <input type="hidden" name="akteId" value={akteId} />
      <Auswahl
        label="Art"
        name="art"
        key={werte.kind ?? "response"} // React übernimmt ein geändertes defaultValue von select nicht
        defaultValue={werte.kind ?? "response"}
        fehler={felder.kind}
      >
        {Object.entries(arten).map(([code, titel]) => (
          <option key={code} value={code}>
            {titel}
          </option>
        ))}
      </Auswahl>
      <Datumsfeld
        label="Fälligkeit"
        name="faelligkeit"
        defaultValue={werte.dueDate ?? ""}
        fehler={felder.dueDate}
      />
      <Feld
        label="Beschreibung (optional)"
        name="beschreibung"
        type="text"
        defaultValue={werte.description ?? ""}
        fehler={felder.description}
      />
      <fieldset>
        <legend>Nur für die Art Jahresgebühr</legend>
        <Feld
          label="Gebührenjahr"
          name="gebuehrenjahr"
          type="text"
          inputMode="numeric"
          defaultValue={werte.feeYear ?? ""}
          fehler={felder.feeYear}
        />
        <Feld
          label="Betrag"
          name="betrag"
          type="text"
          inputMode="decimal"
          defaultValue={werte.amount ?? ""}
          fehler={felder.amount}
        />
        <Feld
          label="Währung"
          name="waehrung"
          type="text"
          maxLength={3}
          defaultValue={werte.currency ?? "EUR"}
          fehler={felder.currency}
        />
      </fieldset>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
      {state.gespeichert ? <Meldung art="erfolg">Frist gespeichert.</Meldung> : null}
      <button type="submit" disabled={pending}>
        Frist anlegen
      </button>
    </form>
  );
}

export function ErledigenFormular({ akteId, fristId }: { akteId: number; fristId: number }) {
  const [state, formAction, pending] = useActionState<FristZustand, FormData>(fristErledigen, {});
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="fristId" value={fristId} />
      <Bestaetigung
        label="Als erledigt markieren"
        frage="Frist wirklich als erledigt markieren? Das lässt sich hier nicht zurücknehmen."
        pending={pending}
        gefahr={false}
      />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}
