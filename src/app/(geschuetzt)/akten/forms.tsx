"use client";

import { useActionState } from "react";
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

function Felder({ laender, typen, werte }: { laender: Option[]; typen: Titel; werte: Werte }) {
  return (
    <>
      <p>
        <label>
          Typ
          <br />
          <select name="typ" defaultValue={werte.type ?? "patent"}>
            {Object.entries(typen).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          Titel
          <br />
          <input name="titel" type="text" defaultValue={werte.title ?? ""} maxLength={300} />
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
          Amtliches Aktenzeichen (optional)
          <br />
          <input
            name="aktenzeichen"
            type="text"
            defaultValue={werte.officialNumber ?? ""}
            maxLength={100}
          />
        </label>
      </p>
      <p>
        <label>
          Anmeldedatum (TT.MM.JJJJ, optional)
          <br />
          <input name="anmeldedatum" type="text" defaultValue={werte.filingDate ?? ""} />
        </label>
      </p>
      <p>
        <label>
          Veröffentlichungsdatum (TT.MM.JJJJ, optional)
          <br />
          <input
            name="veroeffentlichungsdatum"
            type="text"
            defaultValue={werte.publicationDate ?? ""}
          />
        </label>
      </p>
      <p>
        <label>
          Erteilungsdatum (TT.MM.JJJJ, optional)
          <br />
          <input name="erteilungsdatum" type="text" defaultValue={werte.grantDate ?? ""} />
        </label>
      </p>
    </>
  );
}

export function AnlegenFormular({ laender, typen }: { laender: Option[]; typen: Titel }) {
  const [state, formAction, pending] = useActionState<AktenZustand, FormData>(akteAnlegen, {});
  return (
    <form action={formAction}>
      <Felder laender={laender} typen={typen} werte={{}} />
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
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
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={werte.id} />
      <Felder laender={laender} typen={typen} werte={werte} />
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      {state.gespeichert ? <p role="status">Gespeichert.</p> : null}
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
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <p>
        <label>
          Neuer Status
          <br />
          <select name="status" defaultValue={status}>
            {Object.entries(stati).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          Datum des Statuswechsels (TT.MM.JJJJ, leer = heute)
          <br />
          <input name="statusdatum" type="text" />
        </label>
      </p>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      {state.gespeichert ? <p role="status">Status gespeichert.</p> : null}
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
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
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
      <button type="submit" disabled={pending}>
        Entfernen
      </button>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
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
        {state.fehler ? <p role="alert">{state.fehler}</p> : null}
        <button type="submit" disabled={pending}>
          Zur Familie hinzufügen
        </button>
      </form>
      {inFamilie ? (
        <form action={rAction}>
          <input type="hidden" name="akteId" value={akteId} />
          {rState.fehler ? <p role="alert">{rState.fehler}</p> : null}
          <button type="submit" disabled={rPending}>
            Diese Akte aus der Familie entfernen
          </button>
        </form>
      ) : null}
    </>
  );
}
