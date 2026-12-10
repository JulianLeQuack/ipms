"use client";

import { useActionState } from "react";
import { benutzerAnlegen, deaktivieren, rolleAendern, type VerwaltungZustand } from "./actions";

const ROLLEN = [
  { wert: "admin", titel: "Admin" },
  { wert: "bearbeiter", titel: "Bearbeiter" },
  { wert: "lesen", titel: "Lesen" },
] as const;

export function AnlegenFormular() {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    benutzerAnlegen,
    {},
  );
  return (
    <form action={formAction}>
      <p>
        <label>
          E-Mail-Adresse
          <br />
          <input name="email" type="text" inputMode="email" autoComplete="off" />
        </label>
      </p>
      <p>
        <label>
          Rolle
          <br />
          <select name="rolle" defaultValue="lesen">
            {ROLLEN.map((r) => (
              <option key={r.wert} value={r.wert}>
                {r.titel}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          Startpasswort (mindestens 12 Zeichen)
          <br />
          <input name="startpasswort" type="password" autoComplete="new-password" />
        </label>
      </p>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      <button type="submit" disabled={pending}>
        Benutzer anlegen
      </button>
    </form>
  );
}

export function RolleFormular({ benutzerId, rolle }: { benutzerId: number; rolle: string }) {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    rolleAendern,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <select name="rolle" defaultValue={rolle} aria-label="Rolle">
        {ROLLEN.map((r) => (
          <option key={r.wert} value={r.wert}>
            {r.titel}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending}>
        Rolle ändern
      </button>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
    </form>
  );
}

export function DeaktivierenFormular({ benutzerId }: { benutzerId: number }) {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    deaktivieren,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <button type="submit" disabled={pending}>
        Deaktivieren
      </button>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
    </form>
  );
}
