import { NextResponse, type NextRequest } from "next/server";
import { API_FEHLER } from "@/lib/auth/messages";
import { SESSION_COOKIE } from "@/lib/auth/cookie-name";

const PUBLIC_PATHS = ["/anmeldung"];

/**
 * Nur Vorfilter ohne Datenbankzugriff (ADR 0003): ohne Sitzungs-Cookie Umleitung zur Anmeldung
 * bzw. 401 für /api. Die verbindliche Prüfung geschieht in requireRole / requireApiRole.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname) || request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.next();
  }
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return NextResponse.json(
      { fehler: API_FEHLER.nichtAngemeldet },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.redirect(new URL("/anmeldung", request.url), 307);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
