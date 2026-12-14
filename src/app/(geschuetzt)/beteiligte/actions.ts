"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import { createParty, deleteParty, updateParty } from "@/lib/parties/parties";
import { requireRole } from "../../_auth/require-role";

export type BeteiligteZustand = { fehler?: string; gespeichert?: boolean };

function text(value: FormDataEntryValue | null): unknown {
  return typeof value === "string" ? value : undefined;
}

/** Nur Ziffern ergeben eine ID; alles andere führt in der Logik zu "Beteiligter nicht gefunden". */
function parseId(value: FormDataEntryValue | null): number {
  return typeof value === "string" && /^[0-9]{1,10}$/.test(value) ? Number(value) : Number.NaN;
}

function fields(formData: FormData) {
  return {
    name: text(formData.get("name")),
    kind: text(formData.get("art")),
    address: text(formData.get("anschrift")),
    country: text(formData.get("land")),
    email: text(formData.get("email")),
  };
}

export async function beteiligtenAnlegen(
  _prev: BeteiligteZustand,
  formData: FormData,
): Promise<BeteiligteZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await createParty(actor, fields(formData));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/beteiligte");
  redirect(`/beteiligte/${result.id}`);
}

export async function beteiligtenAendern(
  _prev: BeteiligteZustand,
  formData: FormData,
): Promise<BeteiligteZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await updateParty(actor, parseId(formData.get("beteiligterId")), fields(formData));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/beteiligte");
  revalidatePath(`/beteiligte/${result.id}`);
  return { gespeichert: true };
}

export async function beteiligtenLoeschen(
  _prev: BeteiligteZustand,
  formData: FormData,
): Promise<BeteiligteZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await deleteParty(actor, parseId(formData.get("beteiligterId")));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/beteiligte");
  redirect("/beteiligte");
}
