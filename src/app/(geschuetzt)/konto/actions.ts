"use server";

import { redirect } from "next/navigation";
import { MELDUNG } from "@/lib/auth/messages";
import { ForbiddenError, ROLLEN_ALLE } from "@/lib/auth/roles";
import { changeOwnPassword } from "@/lib/auth/users";
import { readSessionToken } from "../../_auth/cookie";
import { requireRole } from "../../_auth/require-role";

/** Passwörter werden nie in den Zustand zurückgegeben. */
export type KontoZustand = { fehler?: string; erfolg?: string };

/** REQ-007: eigenes Passwort ändern; die aktuelle Sitzung bleibt, alle anderen enden. */
export async function eigenesPasswortAendern(
  _prev: KontoZustand,
  formData: FormData,
): Promise<KontoZustand> {
  const user = await requireRole(ROLLEN_ALLE);
  let result;
  try {
    result = await changeOwnPassword(user, await readSessionToken(), {
      current: formData.get("aktuellesPasswort") ?? undefined,
      next: formData.get("neuesPasswort") ?? undefined,
    });
  } catch (error) {
    // Seltener Wettlauf: inzwischen zurückgesetzt oder deaktiviert; die Sitzung ist dann beendet.
    if (error instanceof ForbiddenError) redirect("/anmeldung");
    throw error;
  }
  return result.ok ? { erfolg: MELDUNG.passwortGeaendert } : { fehler: result.fehler };
}
