import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { qk } from "@/lib/queryKeys";
import { getBookingHistory } from "@/services/reservationsService";
import { formatDateTime } from "./guaranteeHistory";
import { bookingHistoryLine, visibleHistory } from "./bookingHistory";

interface BookingHistoryPanelProps {
  bookingId: string;
  // Nom d'une table d'après son identifiant (le journal n'a que les identifiants).
  tableName?: (locationId: string) => string | undefined;
}

// Historique complet de la réservation : création, acceptation, changements,
// tables, messages envoyés, empreinte… du plus récent au plus ancien.
export function BookingHistoryPanel({ bookingId, tableName }: BookingHistoryPanelProps) {
  const query = useQuery({
    queryKey: qk.reservations.history(bookingId),
    queryFn: () => getBookingHistory(bookingId),
  });

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Historique</h3>
      {query.isLoading ? (
        <Skeleton className="h-16" />
      ) : query.isError ? (
        <p className="text-sm text-muted-foreground">Historique indisponible pour le moment.</p>
      ) : (query.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun événement enregistré.</p>
      ) : (
        <ul className="space-y-1.5 rounded-md border p-3 text-sm">
          {visibleHistory(query.data ?? []).map((item) => (
            <li key={item.id} className="flex gap-3">
              <span className="shrink-0 tabular-nums text-muted-foreground">{formatDateTime(item.created_at)}</span>
              <span>{bookingHistoryLine(item, tableName)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
