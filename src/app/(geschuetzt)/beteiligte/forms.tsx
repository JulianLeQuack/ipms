"use client";

import { useActionState } from "react";
import { Auswahl, Feld, Textbereich } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Bestaetigung } from "@/components/ui/bestaetigung";
import { Meldung } from "@/components/ui/meldung";
import type { PartyFieldErrors } from "@/lib/parties/validation";
import {
  beteiligtenAendern,
  beteiligtenAnlegen,
  beteiligtenLoeschen,
  type BeteiligteZustand,
} from "./actions";

type Option = { code: string; name: string };
type Werte = {
  id?: number;
  name?: string;
  kind?: string;
  address?: string | null;
  country?: string;
  email?: string | null;
};

function Felder({
  laender,
  werte,
  felder,
}: {
  laender: Option[];
  werte: Werte;
  felder: PartyFieldErrors;
}) {
  return (
    <div className="formular-raster">
      <Feld
        label="Name"
        name="name"
        type="text"
        defaultValue={werte.name ?? ""}
        maxLength={200}
        fehler={felder.name}
      />
      <Auswahl
        label="Art"
        name="art"
        key={`art-${werte.kind}`} // React übernimmt ein geändertes defaultValue von select nicht
        defaultValue={werte.kind ?? "organisation"}
        fehler={felder.kind}
      >
        <option value="person">Person</option>
        <option value="organisation">Organisation</option>
      </Auswahl>
      <Textbereich
        label="Anschrift"
        name="anschrift"
        defaultValue={werte.address ?? ""}
        maxLength={500}
        rows={3}
        fehler={felder.address}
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
        label="E-Mail-Adresse (optional)"
        name="email"
        type="text"
        inputMode="email"
        defaultValue={werte.email ?? ""}
        fehler={felder.email}
      />
    </div>
  );
}

/** Nach einem Fehler gelten die zurückgegebenen Eingaben, sonst die Vorgaben. */
function aktuelleWerte(vorgabe: Werte, state: BeteiligteZustand): Werte {
  const w = state.werte;
  if (!w) return vorgabe;
  return {
    ...vorgabe,
    name: w.name,
    kind: w.kind,
    address: w.address,
    country: w.country,
    email: w.email,
  };
}

export function AnlegenFormular({ laender }: { laender: Option[] }) {
  const [state, formAction, pending] = useActionState<BeteiligteZustand, FormData>(
    beteiligtenAnlegen,
    {},
  );
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <Felder laender={laender} werte={aktuelleWerte({}, state)} felder={state.felder ?? {}} />
      {state.fehler && !state.felder ? <Meldung>{state.fehler}</Meldung> : null}
      <button type="submit" disabled={pending}>
        Beteiligten anlegen
      </button>
    </form>
  );
}

export function AendernFormular({ laender, werte }: { laender: Option[]; werte: Werte }) {
  const [state, formAction, pending] = useActionState<BeteiligteZustand, FormData>(
    beteiligtenAendern,
    {},
  );
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} data-ungespeichert noValidate>
      <input type="hidden" name="beteiligterId" value={werte.id} />
      <Felder laender={laender} werte={aktuelleWerte(werte, state)} felder={state.felder ?? {}} />
      {state.fehler && !state.felder ? <Meldung>{state.fehler}</Meldung> : null}
      {state.gespeichert ? <Meldung art="erfolg">Gespeichert.</Meldung> : null}
      <button type="submit" disabled={pending}>
        Änderungen speichern
      </button>
    </form>
  );
}

export function LoeschenFormular({ beteiligterId }: { beteiligterId: number }) {
  const [state, formAction, pending] = useActionState<BeteiligteZustand, FormData>(
    beteiligtenLoeschen,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="beteiligterId" value={beteiligterId} />
      <Bestaetigung
        label="Beteiligten löschen"
        frage="Beteiligten endgültig löschen?"
        pending={pending}
      />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}
