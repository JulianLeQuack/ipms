export type Role = "admin" | "bearbeiter" | "lesen";

export const ROLLEN_TITEL: Record<Role, string> = {
  admin: "Admin",
  bearbeiter: "Bearbeiter",
  lesen: "Lesen",
};

export const ROLLEN_ALLE: readonly Role[] = ["admin", "bearbeiter", "lesen"];
export const ROLLEN_ADMIN: readonly Role[] = ["admin"];
// Keine Konstante für "schreibende Rollen": dieses Feature hat außer der Benutzerverwaltung
// (nur Admin), dem Pflicht-Passwortwechsel und dem Abmelden keine ändernden Aktionen.
// Spätere Features legen ihre Rollenlisten selbst fest.

export type SessionUser = {
  id: number;
  email: string;
  role: Role;
  mustChangePassword: boolean;
};

export type AccessDecision =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "unauthenticated" | "password_change_required" | "forbidden" };

/** Zugriffsentscheidung (rein): Anmeldung, dann Pflicht-Passwortwechsel, dann Rolle. */
export function authorize(
  user: SessionUser | null,
  allowed: readonly Role[],
  opts?: { allowPendingPasswordChange?: boolean },
): AccessDecision {
  if (user === null) return { ok: false, reason: "unauthenticated" };
  if (user.mustChangePassword && !opts?.allowPendingPasswordChange) {
    return { ok: false, reason: "password_change_required" };
  }
  if (!allowed.includes(user.role)) return { ok: false, reason: "forbidden" };
  return { ok: true, user };
}

export class ForbiddenError extends Error {
  constructor(message = "Keine Berechtigung.") {
    super(message);
    this.name = "ForbiddenError";
  }
}
