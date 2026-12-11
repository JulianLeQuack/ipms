"use server";

import { redirect } from "next/navigation";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { logout } from "@/lib/auth/session";
import { clearSessionCookie, readSessionToken } from "./cookie";
import { requireRole } from "./require-role";

/** Abmelden ist auch bei ausstehendem Passwortwechsel erlaubt. */
export async function abmelden(): Promise<void> {
  const user = await requireRole(ROLLEN_ALLE, { allowPendingPasswordChange: true });
  await logout(user, await readSessionToken(), new Date());
  await clearSessionCookie();
  redirect("/anmeldung");
}
