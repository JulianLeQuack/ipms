"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import type { PartyFieldErrors } from "@/lib/parties/validation";
import { createParty, deleteParty, updateParty } from "@/lib/parties/parties";
import { requireRole } from "../../_auth/require-role";

/** `werte` führt die Eingaben zurück ins Formular, `felder` nennt den Fehler je Feld (REQ-132). */
export type BeteiligteZustand = {
  fehler?: string;
  felder?: PartyFieldErrors;
  werte?: Record<string, string>;
  gespeichert?: boolean;
};

function werteVon(eingabe: Record<string, unknown>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(eingabe).map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );
}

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
  const eingabe = fields(formData);
  const result = await createParty(actor, eingabe);
  if (!result.ok) return { fehler: result.fehler, felder: result.felder, werte: werteVon(eingabe) };
  revalidatePath("/beteiligte");
  redirect(`/beteiligte/${result.id}`);
}

export async function beteiligtenAendern(
  _prev: BeteiligteZustand,
  formData: FormData,
): Promise<BeteiligteZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const eingabe = fields(formData);
  const result = await updateParty(actor, parseId(formData.get("beteiligterId")), eingabe);
  if (!result.ok) return { fehler: result.fehler, felder: result.felder, werte: werteVon(eingabe) };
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
