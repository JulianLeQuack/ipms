"use server";

import { revalidatePath } from "next/cache";
import { ROLLEN_ADMIN } from "@/lib/auth/roles";
import { changeRole, createUser, deactivateUser } from "@/lib/auth/users";
import { requireRole } from "../../_auth/require-role";

export type VerwaltungZustand = { fehler?: string };

/** Nur Ziffern ergeben eine ID; alles andere führt in der Logik zu "Benutzer nicht gefunden". */
function parseId(value: FormDataEntryValue | null): number {
  return typeof value === "string" && /^[0-9]{1,10}$/.test(value) ? Number(value) : Number.NaN;
}

function text(value: FormDataEntryValue | null): unknown {
  return typeof value === "string" ? value : undefined;
}

function finish(result: { ok: true } | { ok: false; fehler: string }): VerwaltungZustand {
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/benutzer");
  return {};
}

export async function benutzerAnlegen(
  _prev: VerwaltungZustand,
  formData: FormData,
): Promise<VerwaltungZustand> {
  const actor = await requireRole(ROLLEN_ADMIN);
  return finish(
    await createUser(actor, {
      email: text(formData.get("email")),
      role: text(formData.get("rolle")),
      password: text(formData.get("startpasswort")),
    }),
  );
}

export async function rolleAendern(
  _prev: VerwaltungZustand,
  formData: FormData,
): Promise<VerwaltungZustand> {
  const actor = await requireRole(ROLLEN_ADMIN);
  return finish(
    await changeRole(actor, parseId(formData.get("benutzerId")), text(formData.get("rolle"))),
  );
}

export async function deaktivieren(
  _prev: VerwaltungZustand,
  formData: FormData,
): Promise<VerwaltungZustand> {
  const actor = await requireRole(ROLLEN_ADMIN);
  return finish(await deactivateUser(actor, parseId(formData.get("benutzerId"))));
}
