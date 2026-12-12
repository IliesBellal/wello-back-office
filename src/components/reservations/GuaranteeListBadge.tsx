import { CreditCard } from "lucide-react";

import { Badge } from "@/components/ui/badge";

import { guaranteeListBadge } from "./guaranteeTexts";

/** Pastille d'empreinte d'une ligne de la liste ; rien sans empreinte. */
export function GuaranteeListBadge({ status }: { status?: string | null }) {
  const badge = guaranteeListBadge(status);
  if (!badge) return null;
  return (
    <Badge className={`gap-1 whitespace-nowrap ${badge.className}`}>
      <CreditCard className="h-3 w-3" aria-hidden />
      {badge.label}
    </Badge>
  );
}
