"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import { addCaseParty, removeCaseParty } from "@/lib/cases/case-parties";
import { addToFamily, removeFromFamily } from "@/lib/cases/families";
import type { CaseFieldErrors } from "@/lib/cases/validation";
import {
  changeCaseStatus,
  createCase,
  updateCase,
  type StatusFieldErrors,
} from "@/lib/cases/cases";
import { requireRole } from "../../_auth/require-role";

/** `werte` führt die Eingaben zurück ins Formular, `felder` nennt den Fehler je Feld (REQ-132). */
export type AktenZustand = {
  fehler?: string;
  felder?: CaseFieldErrors;
  statusFelder?: StatusFieldErrors;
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
  const eingabe = fields(formData);
  const result = await createCase(actor, eingabe);
  if (!result.ok) return { fehler: result.fehler, felder: result.felder, werte: werteVon(eingabe) };
  revalidatePath("/akten");
  redirect(`/akten/${result.id}`);
}

export async function akteAendern(_prev: AktenZustand, formData: FormData): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const eingabe = fields(formData);
  const result = await updateCase(actor, parseId(formData.get("akteId")), eingabe);
  if (!result.ok) return { fehler: result.fehler, felder: result.felder, werte: werteVon(eingabe) };
  revalidatePath("/akten");
  revalidatePath(`/akten/${result.id}`);
  return { gespeichert: true };
}

export async function statusAendern(
  _prev: AktenZustand,
  formData: FormData,
): Promise<AktenZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const eingabe = {
    status: text(formData.get("status")),
    statusDate: text(formData.get("statusdatum")),
  };
  const result = await changeCaseStatus(actor, parseId(formData.get("akteId")), eingabe);
  if (!result.ok) {
    return { fehler: result.fehler, statusFelder: result.felder, werte: werteVon(eingabe) };
  }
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
