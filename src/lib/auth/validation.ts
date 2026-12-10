import type { Role } from "./roles";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const EMAIL_MAX_LENGTH = 254;
export const PASSWORT_MIN_ZEICHEN = 12;

export function normalizeEmail(s: string): string {
  return s.trim().toLowerCase();
}

export function isValidEmail(s: string): boolean {
  const email = normalizeEmail(s);
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email);
}

/** Mindestens 12 Unicode-Zeichen (Codepoints); kein Trimmen, kein Normalisieren. */
export function isPasswordLongEnough(pw: string): boolean {
  return [...pw].length >= PASSWORT_MIN_ZEICHEN;
}

export function parseRole(s: unknown): Role | null {
  return s === "admin" || s === "bearbeiter" || s === "lesen" ? s : null;
}
