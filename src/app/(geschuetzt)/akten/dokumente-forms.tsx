"use client";

import { useActionState, useState } from "react";
import { dokumentHochladen, dokumentLoeschen, type DokumentZustand } from "./dokumente-actions";

const MAX_BYTES = 25 * 1024 * 1024;
const MELDUNG_ZU_GROSS = "Die Datei ist größer als 25 MB.";

function Fehler({ id, text }: { id: string; text: string | undefined }) {
  return text ? (
    <span id={id} role="alert" style={{ display: "block" }}>
      {text}
    </span>
  ) : null;
}

export function DokumentFormular({
  akteId,
  kategorien,
}: {
  akteId: number;
  kategorien: Record<string, string>;
}) {
  const [state, formAction, pending] = useActionState<DokumentZustand, FormData>(
    dokumentHochladen,
    {},
  );
  const [lokal, setLokal] = useState<string | undefined>();
  const werte = state.werte ?? {};
  const felder = state.felder ?? {};
  const dateiFehler = lokal ?? felder.file;
  const beschreibe = (feld: keyof typeof felder) => (felder[feld] ? `fehler-${feld}` : undefined);
  return (
    <form action={formAction} noValidate>
      <input type="hidden" name="akteId" value={akteId} />
      <p>
        <label>
          Datei (PDF, Word, Excel, Bild oder Text, höchstens 25 MB)
          <br />
          <input
            name="datei"
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.txt"
            aria-invalid={Boolean(dateiFehler)}
            aria-describedby={dateiFehler ? "fehler-file" : undefined}
            onChange={(e) => {
              const datei = e.currentTarget.files?.[0];
              if (datei && datei.size > MAX_BYTES) {
                e.currentTarget.value = "";
                setLokal(MELDUNG_ZU_GROSS);
              } else setLokal(undefined);
            }}
          />
        </label>
        <Fehler id="fehler-file" text={dateiFehler} />
      </p>
      <p>
        <label>
          Titel
          <br />
          <input
            name="titel"
            type="text"
            defaultValue={werte.title ?? ""}
            aria-invalid={Boolean(felder.title)}
            aria-describedby={beschreibe("title")}
          />
        </label>
        <Fehler id="fehler-title" text={felder.title} />
      </p>
      <p>
        <label>
          Kategorie
          <br />
          <select
            name="kategorie"
            key={werte.category ?? "filing"} // React übernimmt ein geändertes defaultValue von select nicht
            defaultValue={werte.category ?? "filing"}
            aria-invalid={Boolean(felder.category)}
            aria-describedby={beschreibe("category")}
          >
            {Object.entries(kategorien).map(([code, titel]) => (
              <option key={code} value={code}>
                {titel}
              </option>
            ))}
          </select>
        </label>
        <Fehler id="fehler-category" text={felder.category} />
      </p>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
      {state.gespeichert ? <p role="status">Dokument gespeichert.</p> : null}
      <button type="submit" disabled={pending}>
        Dokument hochladen
      </button>
    </form>
  );
}

export function LoeschenFormular({ akteId, dokumentId }: { akteId: number; dokumentId: number }) {
  const [state, formAction, pending] = useActionState<DokumentZustand, FormData>(
    dokumentLoeschen,
    {},
  );
  return (
    <form action={formAction}>
      <input type="hidden" name="akteId" value={akteId} />
      <input type="hidden" name="dokumentId" value={dokumentId} />
      <button type="submit" disabled={pending}>
        Dokument löschen
      </button>
      {state.fehler ? <p role="alert">{state.fehler}</p> : null}
    </form>
  );
}
