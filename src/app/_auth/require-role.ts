import { redirect } from "next/navigation";
import { checkAccess } from "@/lib/auth/access";
import { API_FEHLER } from "@/lib/auth/messages";
import type { Role, SessionUser } from "@/lib/auth/roles";
import { DatabaseUnavailableError } from "@/lib/db/pool";
import { readSessionToken } from "./cookie";

type Options = { allowPendingPasswordChange?: boolean };

/**
 * Zentrale serverseitige Prüfung für Seiten, Layouts und Server Actions (Art. 11). Muss die
 * erste Anweisung sein. Ohne Berechtigung wird umgeleitet; Datenbankfehler werden weitergegeben
 * (fail closed, Fehlerseite).
 */
export async function requireRole(allowed: readonly Role[], opts?: Options): Promise<SessionUser> {
  const decision = await checkAccess(await readSessionToken(), new Date(), allowed, opts);
  if (decision.ok) return decision.user;
  if (decision.reason === "unauthenticated") redirect("/anmeldung");
  if (decision.reason === "password_change_required") redirect("/passwort-aendern");
  redirect("/keine-berechtigung");
}

function jsonError(status: number, fehler: string): Response {
  return Response.json({ fehler }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Prüfung für Route Handler: liefert den Benutzer oder eine fertige Fehlerantwort. */
export async function requireApiRole(
  allowed: readonly Role[],
): Promise<{ user: SessionUser } | { response: Response }> {
  let decision;
  try {
    decision = await checkAccess(await readSessionToken(), new Date(), allowed);
  } catch (error) {
    if (error instanceof DatabaseUnavailableError) {
      return { response: jsonError(503, API_FEHLER.nichtVerfuegbar) };
    }
    throw error;
  }
  if (decision.ok) return { user: decision.user };
  if (decision.reason === "unauthenticated") {
    return { response: jsonError(401, API_FEHLER.nichtAngemeldet) };
  }
  if (decision.reason === "password_change_required") {
    return { response: jsonError(403, API_FEHLER.passwortwechsel) };
  }
  return { response: jsonError(403, API_FEHLER.keineBerechtigung) };
}
