"use client";

import { useActionState } from "react";
import { Datumsfeld } from "@/components/ui/datumsfeld";
import { Auswahl, Feld } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Bestaetigung } from "@/components/ui/bestaetigung";
import { Meldung } from "@/components/ui/meldung";
import { MELDUNG_AKTEN as M } from "@/lib/cases/messages";
import type { CaseFieldErrors } from "@/lib/cases/validation";
import {
  akteAendern,
  akteAnlegen,
  ausFamilieEntfernen,
  beteiligtenHinzufuegen,
  familieErweitern,
  statusAendern,
  verknuepfungEntfernen,
  type AktenZustand,
} from "./actions";

type Option = { code: string; name: string };
type Werte = {
  id?: number;
  type?: string;
  title?: string;
  country?: string;
  officialNumber?: string | null;
  filingDate?: string;
  publicationDate?: string;
  grantDate?: string;
  status?: string;
  statusDate?: string;
};
type Titel = Record<string, string>;

function Felder({
  laender,
  typen,
  werte,
  felder,
}: {
  laender: Option[];
  typen: Titel;
  werte: Werte;
  felder: CaseFieldErrors;
}) {
  return (
    <div className="formular-raster">
      <Auswahl
        label="Typ"
        name="typ"
        key={`typ-${werte.type}`} // React übernimmt ein geändertes defaultValue von select nicht
        defaultValue={werte.type ?? "patent"}
        fehler={felder.type}
      >
        {Object.entries(typen).map(([code, titel]) => (
          <option key={code} value={code}>
            {titel}
          </option>
        ))}
      </Auswahl>
      <Feld
        label="Titel"
        name="titel"
        type="text"
        defaultValue={werte.title ?? ""}
        maxLength={300}
        fehler={felder.title}
      />
      <Auswahl
        label="Land"
        name="land"
        key={`land-${werte.country}`}
        defaultValue={werte.country ?? "DE"}
        fehler={felder.country}
      >
        {laender.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </Auswahl>
      <Feld
        label="Amtliches Aktenzeichen (optional)"
        name="aktenzeichen"
        type="text"
        defaultValue={werte.officialNumber ?? ""}
        maxLength={100}
        fehler={felder.officialNumber}
      />
      <Datumsfeld
        label="Anmeldedatum (optional)"
        name="anmeldedatum"
        defaultValue={werte.filingDate ?? ""}
        fehler={felder.filingDate}
      />
      <Datumsfeld
        label="Veröffentlichungsdatum (optional)"
        name="veroeffentlichungsdatum"
        defaultValue={werte.publicationDate ?? ""}
        fehler={felder.publicationDate}
      />
      <Datumsfeld
        label="Erteilungsdatum (optional)"
        name="erteilungsdatum"
        defaultValue={werte.grantDate ?? ""}
        fehler={felder.grantDate}
      />
    </div>
  );
}

/** Nach einem Fehler gelten die zurückgegebenen Eingaben, sonst die Vorgaben der Akte. */
function aktuelleWerte(vorgabe: Werte, state: AktenZustand): Werte {
  const w = state.werte;
  if (!w) return vorgabe;
  return {
    ...vorgabe,
    type: w.type,
    title: w.title,
    country: w.country,
    officialNumber: w.officialNumber,
    filingDate: w.filingDate,
    publicationDate: w.publicationDate,
    grantDate: w.grantDate,
  };
}

export function AnlegenFormular({ laender, typen }: { laender: Option[]; typen: Titel }) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(akteAnlegen, {});
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <Felder
        laender={laender}
        typen={typen}
        werte={aktuelleWerte({}, state)}
        felder={state.felder ?? {}}
      />
      {state.fehler && !state.felder ? <Meldung>{state.fehler}</Meldung> : null}
      <button type="submit" disabled={pending}>
        Akte anlegen
      </button>
    </form>
  );
}

export function AendernFormular({
  laender,
  typen,
  werte,
}: {
  laender: Option[];
  typen: Titel;
  werte: Werte;
}) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(akteAendern, {});
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <input type="hidden" name="akteId" value={werte.id} />
      <Felder
        laender={laender}
        typen={typen}
        werte={aktuelleWerte(werte, state)}
        felder={state.felder ?? {}}
      />
      {state.fehler && !state.felder ? <Meldung>{state.fehler}</Meldung> : null}
      {state.gespeichert ? <Meldung art="erfolg">Gespeichert.</Meldung> : null}
      <button type="submit" disabled={pending}>
        Änderungen speichern
      </button>
    </form>
  );
}

export function StatusFormular({
  akteId,
  status,
  stati,
}: {
  akteId: number;
  status: string;
  stati: Titel;
}) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(statusAendern, {});
  const ref = useFehlerFokus(state);
  const felder = state.statusFelder ?? {};
  const gewaehlt = state.werte?.status ?? status;
  return (
    <form action={formAction} ref={ref} noValidate>
      <input type="hidden" name="akteId" value={akteId} />
      <Auswahl
        label="Neuer Status"
        name="status"
        key={`status-${gewaehlt}`} // React übernimmt ein geändertes defaultValue von select nicht
        defaultValue={gewaehlt}
        hinweis={M.statusHinweis}
        fehler={felder.status}
      >
        {Object.entries(stati).map(([code, titel]) => (
          <option key={code} value={code}>
            {titel}
          </option>
        ))}
      </Auswahl>
      <Datumsfeld
        label="Datum des Statuswechsels (leer = heute)"
        name="statusdatum"
        defaultValue={state.werte?.statusDate ?? ""}
        fehler={felder.statusDate}
      />
      {state.fehler && !state.statusFelder ? <Meldung>{state.fehler}</Meldung> : null}
      {state.gespeichert ? <Meldung art="erfolg">Status gespeichert.</Meldung> : null}
      <button type="submit" disabled={pending}>
        Status ändern
      </button>
    </form>
  );
}

export function BeteiligterHinzufuegenFormular({
  akteId,
  beteiligte,
  rollen,
}: {
  akteId: number;
  beteiligte: { id: number; name: string }[];
  rollen: Titel;
}) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(
    beteiligtenHinzufuegen,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <p>
        <label>
          Beteiligter
          <br />
          <select name="beteiligterId">
            {beteiligte.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          Rolle
          <br />
          <select name="rolle">
            {Object.entries(rollen).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>
      </p>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
      <button type="submit" disabled={pending}>
        Beteiligten hinzufügen
      </button>
    </form>
  );
}

export function EntfernenFormular({
  akteId,
  verknuepfungId,
}: {
  akteId: number;
  verknuepfungId: number;
}) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(
    verknuepfungEntfernen,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="verknuepfungId" value={verknuepfungId} />
      <Bestaetigung
        label="Entfernen"
        frage="Beteiligten aus dieser Akte entfernen?"
        pending={pending}
      />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}

export function FamilieFormular({ akteId, inFamilie }: { akteId: number; inFamilie: boolean }) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(familieErweitern, {});
  const [rState, rAction, rPending] = useActionState<AktenZustand, FormData>(
    ausFamilieEntfernen,
    {},
  );
  return (
    <>
      <form action={formAction}>
        <input type="hidden" name="akteId" value={akteId} />
        <p>
          <label>
            Interne Nummer der Akte, die zur Familie hinzukommt
            <br />
            <input name="nummer" type="text" placeholder="2026-0001" />
          </label>
        </p>
        {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
        <button type="submit" disabled={pending}>
          Zur Familie hinzufügen
        </button>
      </form>
      {inFamilie ? (
        <form action={rAction}>
          <input type="hidden" name="akteId" value={akteId} />
          <Bestaetigung
            label="Diese Akte aus der Familie entfernen"
            frage="Diese Akte aus der Familie lösen? Die übrigen Akten bleiben verbunden."
            pending={rPending}
          />
          {rState.fehler ? <Meldung>{rState.fehler}</Meldung> : null}
        </form>
      ) : null}
    </>
  );
}
