import { ROLLEN_ALLE } from "@/lib/auth/roles";
import { requireApiRole } from "../../_auth/require-role";

/** Datenschnittstelle: aktueller Benutzer (REQ-002, 2; REQ-005, 11). */
export async function GET(): Promise<Response> {
  const result = await requireApiRole(ROLLEN_ALLE);
  if ("response" in result) return result.response;
  return Response.json(
    { email: result.user.email, rolle: result.user.role },
    { headers: { "Cache-Control": "no-store" } },
  );
}
