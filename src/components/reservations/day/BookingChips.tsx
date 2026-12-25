import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { customerHabits, isUnplaced } from "@/lib/bookings/day";
import type { DayBooking } from "@/services/bookingDayService";
import { bookingStatusClassName, bookingStatusLabel } from "@/components/reservations/bookingStatus";

export function BookingStatusBadge({ status }: { status: string }) {
  return <Badge className={cn("whitespace-nowrap", bookingStatusClassName(status))}>{bookingStatusLabel(status)}</Badge>;
}

export function VipStar({ customer, className }: { customer: DayBooking["customer"]; className?: string }) {
  if (!customer.vip) return null;
  return <Star aria-label="Client VIP" className={cn("h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500", className)} />;
}

/** « 1re visite », « 6 visites · 2 absences » ; les absences ressortent. */
export function CustomerHabits({ customer }: { customer: DayBooking["customer"] }) {
  return (
    <span className="text-xs text-muted-foreground">
      {customerHabits(customer).map((text, i) => (
        <span key={text}>
          {i > 0 && " · "}
          <span className={cn(text.includes("absence") && "font-medium text-rose-700")}>{text}</span>
        </span>
      ))}
    </span>
  );
}

/** Tables de la réservation, ou « À placer ». */
export function TablesChip({ booking }: { booking: DayBooking }) {
  if (booking.tables.length > 0) {
    return (
      <span className="inline-flex items-center rounded-md border bg-card px-2 py-0.5 text-sm font-medium">
        {booking.tables.map((t) => t.location_name).join(" + ")}
      </span>
    );
  }
  if (!isUnplaced(booking)) return <span className="text-sm text-muted-foreground">–</span>;
  return <Badge className="whitespace-nowrap border-transparent bg-orange-100 text-orange-800">À placer</Badge>;
}
