"use client";

import { useActionState } from "react";
import { anmelden, type AnmeldeZustand } from "./actions";

export function AnmeldeFormular() {
  const [state, formAction, pending] = useActionState<AnmeldeZustand, FormData>(anmelden, {});
  return (
    <form action={formAction}>
      <p>
        <label>
          E-Mail-Adresse
          <br />
          <input name="email" type="text" inputMode="email" autoComplete="username" />
        </label>
      </p>
      <p>
        <label>
          Passwort
          <br />
          <input name="passwort" type="password" autoComplete="current-password" />
        </label>
      </p>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      <button type="submit" disabled={pending}>
        Anmelden
      </button>
    </form>
  );
}
