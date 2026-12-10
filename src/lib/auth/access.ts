import { authorize, type AccessDecision, type Role } from "./roles";
import { resolveSession } from "./session";

/** Zugriffsentscheidung für ein Sitzungs-Token: Sitzung auflösen, dann `authorize`. */
export async function checkAccess(
  token: string | undefined,
  now: Date,
  allowed: readonly Role[],
  opts?: { allowPendingPasswordChange?: boolean },
): Promise<AccessDecision> {
  return authorize(await resolveSession(token, now), allowed, opts);
}
