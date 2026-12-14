"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import { addCaseParty, removeCaseParty } from "@/lib/cases/case-parties";
import { addToFamily, removeFromFamily } from "@/lib/cases/families";
import { changeCaseStatus, createCase, updateCase } from "@/lib/cases/cases";
import { requireRole } from "../../_auth/require-role";

export type AktenZustand = { fehler?: string; gespeichert?: boolean };

function text(value: FormDataEntryValue | null): unknown {
  return typeof value === "string" ? value : undefined;
}

/** Nur Ziffern ergeben eine ID; alles andere führt in der Logik zu "Akte nicht gefunden". */
function parseId(value: FormDataEntryValue | null): number {
  return typeof value === "string" && /^[0-9]{1,10}$/.test(value) ? Number(value) : Number.NaN;
}

function fields(formData: FormData) {
  return {
    type: text(formData.get("typ")),
    title: text(formData.get("titel")),
    country: text(formData.get("land")),
    officialNumber: text(formData.get("aktenzeichen")),
    filingDate: text(formData.get("anmeldedatum")),
    publicationDate: text(formData.get("veroeffentlichungsdatum")),
    grantDate: text(formData.get("erteilungsdatum")),
  };
}

export async function akteAnlegen(_prev: AktenZustand, formData: FormData): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await createCase(actor, fields(formData));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/akten");
  redirect(`/akten/${result.id}`);
}

export async function akteAendern(_prev: AktenZustand, formData: FormData): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await updateCase(actor, parseId(formData.get("akteId")), fields(formData));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/akten");
  revalidatePath(`/akten/${result.id}`);
  return { gespeichert: true };
}

export async function statusAendern(
  _prev: AktenZustand,
  formData: FormData,
): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await changeCaseStatus(actor, parseId(formData.get("akteId")), {
    status: text(formData.get("status")),
    statusDate: text(formData.get("statusdatum")),
  });
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/akten");
  revalidatePath(`/akten/${result.id}`);
  return { gespeichert: true };
}

export async function beteiligtenHinzufuegen(
  _prev: AktenZustand,
  formData: FormData,
): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const akteId = parseId(formData.get("akteId"));
  const result = await addCaseParty(
    actor,
    akteId,
    parseId(formData.get("beteiligterId")),
    text(formData.get("rolle")),
  );
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath(`/akten/${akteId}`);
  revalidatePath("/beteiligte", "layout");
  return { gespeichert: true };
}

export async function verknuepfungEntfernen(
  _prev: AktenZustand,
  formData: FormData,
): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await removeCaseParty(actor, parseId(formData.get("verknuepfungId")));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath(`/akten/${parseId(formData.get("akteId"))}`);
  revalidatePath("/beteiligte", "layout");
  return { gespeichert: true };
}

export async function familieErweitern(
  _prev: AktenZustand,
  formData: FormData,
): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const akteId = parseId(formData.get("akteId"));
  const result = await addToFamily(actor, akteId, text(formData.get("nummer")));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/akten", "layout");
  return { gespeichert: true };
}

export async function ausFamilieEntfernen(
  _prev: AktenZustand,
  formData: FormData,
): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await removeFromFamily(actor, parseId(formData.get("akteId")));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath("/akten", "layout");
  return { gespeichert: true };
}
