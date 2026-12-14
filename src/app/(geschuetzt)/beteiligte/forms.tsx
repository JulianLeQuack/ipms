"use client";

import { useActionState } from "react";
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

function Felder({ laender, werte }: { laender: Option[]; werte: Werte }) {
  return (
    <>
      <p>
        <label>
          Name
          <br />
          <input name="name" type="text" defaultValue={werte.name ?? ""} maxLength={200} />
        </label>
      </p>
      <p>
        <label>
          Art
          <br />
          <select name="art" defaultValue={werte.kind ?? "organisation"}>
            <option value="person">Person</option>
            <option value="organisation">Organisation</option>
          </select>
        </label>
      </p>
      <p>
        <label>
          Anschrift
          <br />
          <textarea name="anschrift" defaultValue={werte.address ?? ""} maxLength={500} rows={3} />
        </label>
      </p>
      <p>
        <label>
          Land
          <br />
          <select name="land" defaultValue={werte.country ?? "DE"}>
            {laender.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          E-Mail-Adresse (optional)
          <br />
          <input name="email" type="text" inputMode="email" defaultValue={werte.email ?? ""} />
        </label>
      </p>
    </>
  );
}

export function AnlegenFormular({ laender }: { laender: Option[] }) {
  const [state, formAction, pending] = useActionState<BeteiligteZustand, FormData>(
    beteiligtenAnlegen,
    {},
  );
  return (
    <form action={formAction}>
      <Felder laender={laender} werte={{}} />
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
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
  return (
    <form action={formAction}>
      <input type="hidden" name="beteiligterId" value={werte.id} />
      <Felder laender={laender} werte={werte} />
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      {state.gespeichert ? <p role="status">Gespeichert.</p> : null}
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
      <button type="submit" disabled={pending}>
        Beteiligten löschen
      </button>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
    </form>
  );
}
