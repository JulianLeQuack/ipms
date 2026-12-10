import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth/cookie-name";

/** `Secure` ist Standard; nur für lokalen Betrieb über HTTP mit IPMS_COOKIE_SECURE=false aus. */
function secureCookie(): boolean {
  return process.env.IPMS_COOKIE_SECURE !== "false";
}

export async function readSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** Sitzungs-Cookie ohne Max-Age: das Ende der Sitzung bestimmt der Server. */
export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: secureCookie(),
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
