"use server";

import { MELDUNG } from "@/lib/auth/messages";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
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
  const result = await changeOwnPassword(user, await readSessionToken(), {
    current: formData.get("aktuellesPasswort") ?? undefined,
    next: formData.get("neuesPasswort") ?? undefined,
  });
  return result.ok ? { erfolg: MELDUNG.passwortGeaendert } : { fehler: result.fehler };
}
