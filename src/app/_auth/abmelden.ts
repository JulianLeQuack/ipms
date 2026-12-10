"use server";

import { redirect } from "next/navigation";
import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { endSession } from "@/lib/auth/session";
import { clearSessionCookie, readSessionToken } from "./cookie";
import { requireRole } from "./require-role";

/** Abmelden ist auch bei ausstehendem Passwortwechsel erlaubt. */
export async function abmelden(): Promise<void> {
  await requireRole(ROLLEN_ALLE, { allowPendingPasswordChange: true });
  await endSession(await readSessionToken());
  await clearSessionCookie();
  redirect("/anmeldung");
}
