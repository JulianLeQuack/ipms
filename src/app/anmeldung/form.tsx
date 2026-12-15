"use client";

import { useActionState } from "react";
import { Feld } from "@/components/ui/feld";
import { Meldung } from "@/components/ui/meldung";
import { anmelden, type AnmeldeZustand } from "./actions";

export function AnmeldeFormular() {
  const [state, formAction, pending] = useActionState<AnmeldeZustand, FormData>(anmelden, {});
  return (
    <form action={formAction}>
      <Feld
        label="E-Mail-Adresse"
        name="email"
        type="text"
        inputMode="email"
        autoComplete="username"
        defaultValue={state.email ?? ""}
      />
      <Feld label="Passwort" name="passwort" type="password" autoComplete="current-password" />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
      <button type="submit" disabled={pending}>
        Anmelden
      </button>
    </form>
  );
}
