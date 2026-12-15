"use server";

import { revalidatePath } from "next/cache";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import { cancelDeadline, completeDeadline, createDeadline } from "@/lib/deadlines/deadlines";
import type { FieldErrors } from "@/lib/deadlines/validation";
import { requireRole } from "../../_auth/require-role";

/** `werte` führt die eingegebenen Texte zurück ins Formular, damit nichts verloren geht. */
export type FristZustand = {
  felder?: FieldErrors;
  fehler?: string;
  werte?: Record<string, string>;
  gespeichert?: boolean;
  /** Unplausibles Datum, das mit erneutem Absenden bestätigt wird (REQ-040, 12, 13). */
  rueckfrage?: string;
};

const FELDER = ["kind", "dueDate", "description", "feeYear", "amount", "currency"] as const;
const FORMULARNAMEN: Record<(typeof FELDER)[number], string> = {
  kind: "art",
  dueDate: "faelligkeit",
  description: "beschreibung",
  feeYear: "gebuehrenjahr",
  amount: "betrag",
  currency: "waehrung",
};

function parseId(value: FormDataEntryValue | null): number {
  return typeof value === "string" && /^[0-9]{1,10}$/.test(value) ? Number(value) : Number.NaN;
}

export async function fristAnlegen(_prev: FristZustand, formData: FormData): Promise<FristZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const akteId = parseId(formData.get("akteId"));
  const input: Record<string, string> = {};
  for (const feld of FELDER) {
    const v = formData.get(FORMULARNAMEN[feld]);
    input[feld] = typeof v === "string" ? v : "";
  }
  const bestaetigt = formData.get("bestaetigt");
  const result = await createDeadline(actor, akteId, {
    ...input,
    bestaetigt: typeof bestaetigt === "string" ? bestaetigt : "",
  });
  if (!result.ok) {
    return {
      felder: result.felder,
      fehler: result.allgemein,
      werte: input,
      rueckfrage: result.rueckfrage,
    };
  }
  revalidatePath(`/akten/${akteId}`);
  return { gespeichert: true };
}

export async function fristErledigen(
  _prev: FristZustand,
  formData: FormData,
): Promise<FristZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await completeDeadline(actor, parseId(formData.get("fristId")));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath(`/akten/${parseId(formData.get("akteId"))}`);
  revalidatePath("/fristen");
  revalidatePath("/");
  return { gespeichert: true };
}

export type StornoZustand = { felder?: { grund?: string }; fehler?: string; grund?: string };

/** Frist mit Pflichtgrund stornieren (REQ-044). */
export async function fristStornieren(
  _prev: StornoZustand,
  formData: FormData,
): Promise<StornoZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const roh = formData.get("grund");
  const grund = typeof roh === "string" ? roh : "";
  const result = await cancelDeadline(actor, parseId(formData.get("fristId")), { grund });
  if (!result.ok)
    return "felder" in result ? { felder: result.felder, grund } : { fehler: result.fehler, grund };
  revalidatePath(`/akten/${parseId(formData.get("akteId"))}`);
  revalidatePath("/fristen");
  revalidatePath("/");
  return {};
}
