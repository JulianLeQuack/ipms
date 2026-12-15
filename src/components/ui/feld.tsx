import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

type Gemeinsam = { label: string; hinweis?: string; fehler?: string };

function Rahmen({
  id,
  label,
  hinweis,
  fehler,
  children,
}: Gemeinsam & { id: string; children: ReactNode }) {
  return (
    <div className="feld">
      <label htmlFor={id}>{label}</label>
      {children}
      {hinweis ? (
        <p className="feld-hinweis" id={`${id}-hinweis`}>
          {hinweis}
        </p>
      ) : null}
      {fehler ? (
        <p className="feld-fehler" id={`${id}-fehler`}>
          {fehler}
        </p>
      ) : null}
    </div>
  );
}

function beschreibung(id: string, g: Gemeinsam) {
  const ids = [g.hinweis ? `${id}-hinweis` : "", g.fehler ? `${id}-fehler` : ""].filter(Boolean);
  return {
    "aria-describedby": ids.length ? ids.join(" ") : undefined,
    "aria-invalid": g.fehler ? (true as const) : undefined,
  };
}

/** Eingabefeld mit Beschriftung, Hinweis und Feldfehler (REQ-130). */
export function Feld({
  label,
  hinweis,
  fehler,
  ...rest
}: Gemeinsam & Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & { name: string }) {
  const id = useId();
  return (
    <Rahmen id={id} label={label} hinweis={hinweis} fehler={fehler}>
      <input id={id} {...beschreibung(id, { label, hinweis, fehler })} {...rest} />
    </Rahmen>
  );
}

/** Auswahlfeld mit Beschriftung und Feldfehler (REQ-130). */
export function Auswahl({
  label,
  hinweis,
  fehler,
  children,
  ...rest
}: Gemeinsam & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id"> & { name: string }) {
  const id = useId();
  return (
    <Rahmen id={id} label={label} hinweis={hinweis} fehler={fehler}>
      <select id={id} {...beschreibung(id, { label, hinweis, fehler })} {...rest}>
        {children}
      </select>
    </Rahmen>
  );
}
