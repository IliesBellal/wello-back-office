import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CreditCard } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  bookingGuaranteeService,
  formatCents,
  GUARANTEE_STATUS_LABELS,
} from "@/services/bookingGuaranteeService";
import { GUARANTEES_TO_PROCESS_KEY, guaranteeStatusClassName } from "./guaranteeTexts";

const formatDay = (value: string, pattern: string): string => {
  const parsed = parseISO(value);
  return Number.isNaN(parsed.getTime()) ? "-" : format(parsed, pattern, { locale: fr });
};

/**
 * « Empreintes à traiter » : absences et annulations tardives dont les frais
 * peuvent encore être prélevés. Masquée quand il n'y a rien à traiter.
 */
export function GuaranteesToProcessCard({ onOpen }: { onOpen: (bookingId: string) => void }) {
  const query = useQuery({
    queryKey: GUARANTEES_TO_PROCESS_KEY,
    queryFn: bookingGuaranteeService.listToProcess,
    staleTime: 60_000,
  });

  const items = query.data ?? [];
  if (items.length === 0) return null;

  return (
    <Card className="border-amber-300" data-testid="guarantees-to-process">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <CreditCard className="h-4 w-4 text-amber-700" />
          Empreintes à traiter ({items.length})
        </CardTitle>
        <CardDescription>
          Absences et annulations tardives dont les frais peuvent encore être prélevés (ou dont le prélèvement
          automatique est prévu).
        </CardDescription>
      </CardHeader>
      <CardContent className="divide-y p-0">
        {items.map((item) => (
          <div key={item.booking_id} className="flex flex-wrap items-center gap-3 px-6 py-3 text-sm">
            <div className="min-w-[180px] flex-1">
              <p className="font-medium">{item.customer_name || "Client"}</p>
              <p className="text-muted-foreground">
                {formatDay(item.start_at, "EEE d MMM 'à' HH:mm")} · {item.party_size} couvert
                {item.party_size > 1 ? "s" : ""} · {item.late_cancellation ? "annulation tardive" : "absence"}
              </p>
            </div>
            <Badge className={guaranteeStatusClassName(item.guarantee_status)}>
              {GUARANTEE_STATUS_LABELS[item.guarantee_status] ?? item.guarantee_status}
            </Badge>
            <div className="text-right">
              <p className="font-medium">{formatCents(item.max_amount_cents)}</p>
              <p className="text-xs text-muted-foreground">
                {item.auto_charge_at
                  ? `prélevés automatiquement le ${formatDay(item.auto_charge_at, "d MMM 'à' HH:mm")}`
                  : `jusqu'au ${formatDay(item.charge_deadline, "d MMM")}`}
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => onOpen(item.booking_id)}>
              Traiter
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
