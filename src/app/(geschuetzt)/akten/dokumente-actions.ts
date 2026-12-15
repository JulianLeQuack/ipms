"use server";

import { revalidatePath } from "next/cache";
import { ROLLEN_BEARBEITEN } from "@/lib/auth/roles";
import { deleteDocument, uploadDocument } from "@/lib/documents/documents";
import type { FieldErrors } from "@/lib/documents/validation";
import { requireRole } from "../../_auth/require-role";

/** `werte` führt Titel und Kategorie zurück ins Formular; die Datei muss neu gewählt werden. */
export type DokumentZustand = {
  felder?: FieldErrors;
  fehler?: string;
  werte?: Record<string, string>;
  gespeichert?: boolean;
};

function parseId(value: FormDataEntryValue | null): number {
  return typeof value === "string" && /^[0-9]{1,10}$/.test(value) ? Number(value) : Number.NaN;
}

export async function dokumentHochladen(
  _prev: DokumentZustand,
  formData: FormData,
): Promise<DokumentZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const akteId = parseId(formData.get("akteId"));
  const text = (name: string) => {
    const v = formData.get(name);
    return typeof v === "string" ? v : "";
  };
  const input = { title: text("titel"), category: text("kategorie") };
  const datei = formData.get("datei");
  const file =
    datei instanceof File && datei.name !== ""
      ? { name: datei.name, bytes: new Uint8Array(await datei.arrayBuffer()) }
      : null;
  const result = await uploadDocument(actor, akteId, input, file);
  if (!result.ok) return { felder: result.felder, fehler: result.allgemein, werte: input };
  revalidatePath(`/akten/${akteId}`);
  return { gespeichert: true };
}

export async function dokumentLoeschen(
  _prev: DokumentZustand,
  formData: FormData,
): Promise<DokumentZustand> {
  const actor = await requireRole(ROLLEN_BEARBEITEN);
  const result = await deleteDocument(actor, parseId(formData.get("dokumentId")));
  if (!result.ok) return { fehler: result.fehler };
  revalidatePath(`/akten/${parseId(formData.get("akteId"))}`);
  return { gespeichert: true };
}
