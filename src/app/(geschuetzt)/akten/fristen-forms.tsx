"use client";

import { useActionState, useState } from "react";
import { Datumsfeld } from "@/components/ui/datumsfeld";
import { Auswahl, Feld } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Bestaetigung } from "@/components/ui/bestaetigung";
import { Meldung } from "@/components/ui/meldung";
import {
  fristAnlegen,
  fristErledigen,
  fristStornieren,
  type FristZustand,
  type StornoZustand,
} from "./fristen-actions";

type Titel = Record<string, string>;

export function FristFormular({ akteId, arten }: { akteId: number; arten: Titel }) {
  const [state, formAction, pending] = useActionState<FristZustand, FormData>(fristAnlegen, {});
  const ref = useFehlerFokus(state);
  const werte = state.werte ?? {};
  const felder = state.felder ?? {};
  // Gewählte Art: folgt der Auswahl und nach jedem Absenden dem Stand des Formulars (REQ-138, 6)
  const [art, setArt] = useState(werte.kind ?? "response");
  const [letzterStand, setLetzterStand] = useState(state);
  if (state !== letzterStand) {
    setLetzterStand(state);
    setArt(werte.kind ?? "response");
  }
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="bestaetigt" value={state.rueckfrage ?? ""} />
      <div className="formular-raster">
        <Auswahl
          label="Art"
          name="art"
          key={werte.kind ?? "response"} // React übernimmt ein geändertes defaultValue von select nicht
          defaultValue={werte.kind ?? "response"}
          fehler={felder.kind}
          onChange={(e) => setArt(e.currentTarget.value)}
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
      </div>
      {art === "annual_fee" ? (
        <fieldset>
          <legend>Jahresgebühr</legend>
          <div className="formular-raster">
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
          </div>
        </fieldset>
      ) : null}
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

/** Stornieren mit Pflichtgrund: erst nach Klick erscheint das Feld Grund (REQ-044, 2, 9). */
export function StornierenFormular({ akteId, fristId }: { akteId: number; fristId: number }) {
  const [state, formAction, pending] = useActionState<StornoZustand, FormData>(fristStornieren, {});
  const [offen, setOffen] = useState(false);
  const ref = useFehlerFokus(state);
  if (!offen) {
    return (
      <button type="button" className="knopf-sekundaer" onClick={() => setOffen(true)}>
        Stornieren
      </button>
    );
  }
  return (
    <form action={formAction} ref={ref} noValidate className="storno">
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="fristId" value={fristId} />
      <span className="rueckfrage" role="group" aria-label="Frist stornieren">
        <Feld
          label="Grund für das Stornieren"
          name="grund"
          type="text"
          maxLength={500}
          defaultValue={state.grund ?? ""}
          fehler={state.felder?.grund}
          autoFocus
        />
        <button type="submit" className="knopf-gefahr" disabled={pending}>
          Stornieren bestätigen
        </button>{" "}
        <button type="button" className="knopf-sekundaer" onClick={() => setOffen(false)}>
          Abbrechen
        </button>
      </span>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}
