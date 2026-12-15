import { STATUS_TITEL, type CaseStatus } from "@/lib/cases/validation";
import { Badge, type Ton } from "./seite";

const STATUS_TON: Record<CaseStatus, Ton> = {
  in_preparation: "neutral",
  filed: "info",
  granted: "erfolg",
  rejected: "fehler",
  withdrawn: "neutral",
  lapsed: "warnung",
};

/** Status einer Akte als farbige Kennzeichnung mit Text. */
export function AktenStatus({ status }: { status: CaseStatus }) {
  return <Badge ton={STATUS_TON[status]}>{STATUS_TITEL[status]}</Badge>;
}
