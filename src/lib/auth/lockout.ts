export const MAX_FEHLVERSUCHE = 5;
export const SPERRDAUER_MS = 15 * 60 * 1000;

export type LockState = { failedAttempts: number; lockedUntil: Date | null };

/**
 * Entscheidung über einen Anmeldeversuch (rein). Während der Sperre wird abgelehnt, auch bei
 * richtigem Passwort; der Zustand bleibt unverändert. Der fünfte Fehlversuch in Folge sperrt
 * für 15 Minuten und setzt den Zähler zurück.
 */
export function evaluateAttempt(
  state: LockState,
  passwordCorrect: boolean,
  now: Date,
): { allowed: boolean; next: LockState } {
  if (state.lockedUntil !== null && now.getTime() < state.lockedUntil.getTime()) {
    return { allowed: false, next: state };
  }
  if (passwordCorrect) {
    return { allowed: true, next: { failedAttempts: 0, lockedUntil: null } };
  }
  const failed = state.failedAttempts + 1;
  if (failed >= MAX_FEHLVERSUCHE) {
    return {
      allowed: false,
      next: { failedAttempts: 0, lockedUntil: new Date(now.getTime() + SPERRDAUER_MS) },
    };
  }
  return { allowed: false, next: { failedAttempts: failed, lockedUntil: null } };
}
