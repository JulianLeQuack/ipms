"use client";

import { useActionState } from "react";
import { passwortAendern, type PasswortZustand } from "./actions";

export function PasswortFormular() {
  const [state, formAction, pending] = useActionState<PasswortZustand, FormData>(
    passwortAendern,
    {},
  );
  return (
    <form action={formAction}>
      <p>
        <label>
          Neues Passwort (mindestens 12 Zeichen)
          <br />
          <input name="neuesPasswort" type="password" autoComplete="new-password" />
        </label>
      </p>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      <button type="submit" disabled={pending}>
        Passwort speichern
      </button>
    </form>
  );
}
