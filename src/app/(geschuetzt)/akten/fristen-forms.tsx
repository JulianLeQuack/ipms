"use client";

import { useActionState } from "react";
import { fristAnlegen, fristErledigen, type FristZustand } from "./fristen-actions";

type Titel = Record<string, string>;

function Fehler({ id, text }: { id: string; text: string | undefined }) {
  return text ? (
    <span id={id} role="alert" style={{ display: "block" }}>
      {text}
    </span>
  ) : null;
}

export function FristFormular({ akteId, arten }: { akteId: number; arten: Titel }) {
  const [state, formAction, pending] = useActionState<FristZustand, FormData>(fristAnlegen, {});
  const werte = state.werte ?? {};
  const felder = state.felder ?? {};
  const beschreibe = (feld: keyof typeof felder) => (felder[feld] ? `fehler-${feld}` : undefined);
  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="akteId" value={akteId} />
      <p>
        <label>
          Art
          <br />
          <select
            name="art"
            key={werte.kind ?? "response"} // React übernimmt ein geändertes defaultValue von select nicht
            defaultValue={werte.kind ?? "response"}
            aria-invalid={Boolean(felder.kind)}
            aria-describedby={beschreibe("kind")}
          >
            {Object.entries(arten).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>
        <Fehler id="fehler-kind" text={felder.kind} />
      </p>
      <p>
        <label>
          Fälligkeit
          <br />
          <input
            name="faelligkeit"
            type="date"
            defaultValue={werte.dueDate ?? ""}
            aria-invalid={Boolean(felder.dueDate)}
            aria-describedby={beschreibe("dueDate")}
          />
        </label>
        <Fehler id="fehler-dueDate" text={felder.dueDate} />
      </p>
      <p>
        <label>
          Beschreibung (optional)
          <br />
          <input
            name="beschreibung"
            type="text"
            defaultValue={werte.description ?? ""}
            aria-invalid={Boolean(felder.description)}
            aria-describedby={beschreibe("description")}
          />
        </label>
        <Fehler id="fehler-description" text={felder.description} />
      </p>
      <fieldset>
        <legend>Nur für die Art Jahresgebühr</legend>
        <p>
          <label>
            Gebührenjahr
            <br />
            <input
              name="gebuehrenjahr"
              type="text"
              inputMode="numeric"
              defaultValue={werte.feeYear ?? ""}
              aria-invalid={Boolean(felder.feeYear)}
              aria-describedby={beschreibe("feeYear")}
            />
          </label>
          <Fehler id="fehler-feeYear" text={felder.feeYear} />
        </p>
        <p>
          <label>
            Betrag
            <br />
            <input
              name="betrag"
              type="text"
              inputMode="decimal"
              defaultValue={werte.amount ?? ""}
              aria-invalid={Boolean(felder.amount)}
              aria-describedby={beschreibe("amount")}
            />
          </label>
          <Fehler id="fehler-amount" text={felder.amount} />
        </p>
        <p>
          <label>
            Währung
            <br />
            <input
              name="waehrung"
              type="text"
              maxLength={3}
              defaultValue={werte.currency ?? "EUR"}
              aria-invalid={Boolean(felder.currency)}
              aria-describedby={beschreibe("currency")}
            />
          </label>
          <Fehler id="fehler-currency" text={felder.currency} />
        </p>
      </fieldset>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      {state.gespeichert ? <p role="status">Frist gespeichert.</p> : null}
      <button type="submit" disabled={pending}>
        Frist anlegen
      </button>
    </form>
  );
}

export function ErledigenFormular({ akteId, fristId }: { akteId: number; fristId: number }) {
  const [state, formAction, pending] = useActionState<FristZustand, FormData>(fristErledigen, {});
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="fristId" value={fristId} />
      <button type="submit" disabled={pending}>
        Als erledigt markieren
      </button>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
    </form>
  );
}
