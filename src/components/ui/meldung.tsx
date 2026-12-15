import type { ReactNode } from "react";

/** Seiten- oder Formularmeldung; Fehler werden vorgelesen (role="alert"). */
export function Meldung({
  art = "fehler",
  children,
}: {
  art?: "fehler" | "erfolg";
  children: ReactNode;
}) {
  return (
    <p className={`meldung meldung-${art}`} role={art === "fehler" ? "alert" : "status"}>
      {children}
    </p>
  );
}
