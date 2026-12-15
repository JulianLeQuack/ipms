"use server";

import { redirect } from "next/navigation";
import { AuditWriteError } from "@/lib/audit/record";
import { login } from "@/lib/auth/login";
import { MELDUNG } from "@/lib/auth/messages";
import { endSession } from "@/lib/auth/session";
import { DatabaseUnavailableError } from "@/lib/db/pool";
import { readSessionToken, setSessionCookie } from "../_auth/cookie";

/** `email` führt die eingegebene Adresse nach einem Fehler zurück (REQ-132, 5); nie das Passwort. */
export type AnmeldeZustand = { fehler?: string; email?: string };

// Öffentlich: die einzige Server Action ohne requireRole (design.md, Prüfregel).
export async function anmelden(_prev: AnmeldeZustand, formData: FormData): Promise<AnmeldeZustand> {
  const email = formData.get("email");
  const passwort = formData.get("passwort");
  const zurueck = typeof email === "string" ? email : "";
  let result;
  try {
    result = await login(email, passwort, new Date());
  } catch (error) {
    if (error instanceof DatabaseUnavailableError || error instanceof AuditWriteError) {
      return { fehler: MELDUNG.anmeldungTechnisch, email: zurueck };
    }
    throw error;
  }
  if (!result.ok) return { fehler: MELDUNG.anmeldungFehlgeschlagen, email: zurueck };

  // Sitzungsfixierung: Cookie ersetzen und die zuvor mitgeschickte Sitzung löschen.
  const previous = await readSessionToken();
  await setSessionCookie(result.token);
  if (previous !== undefined && previous !== result.token) {
    try {
      await endSession(previous);
    } catch (error) {
      if (!(error instanceof DatabaseUnavailableError)) throw error;
      console.error("Anmeldung: die alte Sitzung konnte nicht gelöscht werden.");
    }
  }
  redirect(result.mustChangePassword ? "/passwort-aendern" : "/");
}
