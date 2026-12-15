"use client";

import { useActionState } from "react";
import { Feld } from "@/components/ui/feld";
import { Meldung } from "@/components/ui/meldung";
import { passwortAendern, type PasswortZustand } from "./actions";

export function PasswortFormular() {
  const [state, formAction, pending] = useActionState<PasswortZustand, FormData>(
    passwortAendern,
    {},
  );
  return (
    <form action={formAction}>
      <Feld
        label="Neues Passwort (mindestens 12 Zeichen)"
        name="neuesPasswort"
        type="password"
        autoComplete="new-password"
      />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
      <button type="submit" disabled={pending}>
        Passwort speichern
      </button>
    </form>
  );
}
