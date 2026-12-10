"use server";

import { redirect } from "next/navigation";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { changeInitialPassword } from "@/lib/auth/users";
import { requireRole } from "../_auth/require-role";

export type PasswortZustand = { fehler?: string };

export async function passwortAendern(
  _prev: PasswortZustand,
  formData: FormData,
): Promise<PasswortZustand> {
  const user = await requireRole(ROLLEN_ALLE, { allowPendingPasswordChange: true });
  const result = await changeInitialPassword(user, formData.get("neuesPasswort"));
  if (!result.ok) return { fehler: result.fehler };
  redirect("/");
}
