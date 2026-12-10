"use server";

import { redirect } from "next/navigation";
import { login } from "@/lib/auth/login";
import { MELDUNG } from "@/lib/auth/messages";
import { endSession } from "@/lib/auth/session";
import { DatabaseUnavailableError } from "@/lib/db/pool";
import { readSessionToken, setSessionCookie } from "../_auth/cookie";

export type AnmeldeZustand = { fehler?: string };

// Öffentlich: die einzige Server Action ohne requireRole (design.md, Prüfregel).
export async function anmelden(_prev: AnmeldeZustand, formData: FormData): Promise<AnmeldeZustand> {
  const email = formData.get("email");
  const passwort = formData.get("passwort");
  if (typeof email !== "string" || typeof passwort !== "string") {
    return { fehler: MELDUNG.anmeldungFehlgeschlagen };
  }
  let result;
  try {
    result = await login(email, passwort, new Date());
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) return { fehler: MELDUNG.anmeldungTechnisch };
    throw error;
  }
  if (!result.ok) return { fehler: MELDUNG.anmeldungFehlgeschlagen };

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
