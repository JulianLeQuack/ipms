"use client";

import { useActionState, useState } from "react";
import { Auswahl, Feld } from "@/components/ui/feld";
import { useFehlerFokus } from "@/components/ui/fokus";
import { Bestaetigung } from "@/components/ui/bestaetigung";
import { Meldung } from "@/components/ui/meldung";
import { ROLLEN_ALLE, ROLLEN_TITEL } from "@/lib/auth/roles";
import {
  benutzerAnlegen,
  deaktivieren,
  passwortZuruecksetzen,
  reaktivieren,
  rolleAendern,
  type VerwaltungZustand,
} from "./actions";

const ROLLEN = ROLLEN_ALLE.map((wert) => ({ wert, titel: ROLLEN_TITEL[wert] }));

export function AnlegenFormular() {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    benutzerAnlegen,
    {},
  );
  const ref = useFehlerFokus(state);
  return (
    <form action={formAction} ref={ref} data-ungespeichert>
      <div className="formular-raster">
        <Feld
          label="E-Mail-Adresse"
          name="email"
          type="text"
          inputMode="email"
          autoComplete="off"
          defaultValue={state.werte?.email ?? ""}
        />
        <Auswahl
          label="Rolle"
          name="rolle"
          key={state.werte?.rolle ?? "lesen"} // React übernimmt ein geändertes defaultValue von select nicht
          defaultValue={state.werte?.rolle ?? "lesen"}
        >
          {ROLLEN.map((r) => (
            <option key={r.wert} value={r.wert}>
              {r.titel}
            </option>
          ))}
        </Auswahl>
        <Feld
          label="Startpasswort (mindestens 12 Zeichen)"
          name="startpasswort"
          type="password"
          autoComplete="new-password"
        />
      </div>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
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
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}

export function DeaktivierenFormular({
  benutzerId,
  eigenesKonto = false,
}: {
  benutzerId: number;
  eigenesKonto?: boolean;
}) {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    deaktivieren,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <Bestaetigung
        label="Deaktivieren"
        frage={
          eigenesKonto
            ? "Das ist dein eigenes Konto. Wirklich deaktivieren? Du wirst abgemeldet."
            : "Konto wirklich deaktivieren? Die Person wird abgemeldet."
        }
        pending={pending}
      />
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}

/** REQ-006: aufklappbar, damit die Tabelle ruhig bleibt; schließt nach Erfolg. */
export function ZuruecksetzenFormular({
  benutzerId,
  email,
}: {
  benutzerId: number;
  email: string;
}) {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    passwortZuruecksetzen,
    {},
  );
  const [offen, setOffen] = useState(false);
  const [letzterStand, setLetzterStand] = useState(state);
  if (state !== letzterStand) {
    setLetzterStand(state);
    if (state.erfolg) setOffen(false);
  }
  const ref = useFehlerFokus(state);
  if (!offen) {
    return (
      <>
        <button type="button" className="knopf-sekundaer" onClick={() => setOffen(true)}>
          Passwort zurücksetzen
        </button>
        {state.erfolg ? <Meldung art="erfolg">{state.erfolg}</Meldung> : null}
      </>
    );
  }
  return (
    <form action={formAction} ref={ref} noValidate>
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <span className="rueckfrage" role="group" aria-label={`Passwort zurücksetzen für ${email}`}>
        <Feld
          label="Neues Startpasswort (mindestens 12 Zeichen)"
          name="startpasswort"
          type="password"
          autoComplete="new-password"
          autoFocus
        />
        <button type="submit" disabled={pending}>
          Zurücksetzen bestätigen
        </button>{" "}
        <button type="button" className="knopf-sekundaer" onClick={() => setOffen(false)}>
          Abbrechen
        </button>
      </span>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}

/** REQ-008 */
export function ReaktivierenFormular({ benutzerId }: { benutzerId: number }) {
  const [state, formAction, pending] = useActionState<VerwaltungZustand, FormData>(
    reaktivieren,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="benutzerId" value={benutzerId} />
      <button type="submit" className="knopf-sekundaer" disabled={pending}>
        Reaktivieren
      </button>
      {state.fehler ? <Meldung>{state.fehler}</Meldung> : null}
    </form>
  );
}
