"use client";

import { useActionState } from "react";
import { Feld } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Meldung } from "@/components/ui/meldung";
import { eigenesPasswortAendern, type KontoZustand } from "./actions";

export function EigenesPasswortFormular() {
  const [state, formAction, pending] = useActionState<KontoZustand, FormData>(
    eigenesPasswortAendern,
    {},
  );
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} noValidate aria-label="Passwort ändern">
      <div className="formular-raster">
        <Feld
          label="Aktuelles Passwort"
          name="aktuellesPasswort"
          type="password"
          autoComplete="current-password"
        />
        <Feld
          label="Neues Passwort (mindestens 12 Zeichen)"
          name="neuesPasswort"
          type="password"
          autoComplete="new-password"
        />
      </div>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
      {state.erfolg ? <Meldung art="erfolg">{state.erfolg}</Meldung> : null}
      <button type="submit" disabled={pending}>
        Passwort ändern
      </button>
    </form>
  );
}
