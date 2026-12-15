"use server";

import { revalidatePath } from "next/cache";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import { completeDeadline, createDeadline } from "@/lib/deadlines/deadlines";
import type { FieldErrors } from "@/lib/deadlines/validation";
import { requireRole } from "../../_auth/require-role";

/** `werte` führt die eingegebenen Texte zurück ins Formular, damit nichts verloren geht. */
export type FristZustand = {
  felder?: FieldErrors;
  fehler?: string;
  werte?: Record<string, string>;
  gespeichert?: boolean;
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
  const result = await createDeadline(actor, akteId, input);
  if (!result.ok) return { felder: result.felder, fehler: result.allgemein, werte: input };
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
