import { useQueries } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { qk } from "@/lib/queryKeys";
import { clock, dayLabel, inService, isExpected, servicesOf, summarize } from "@/lib/bookings/day";
import { bookingBlockClassName } from "@/components/reservations/bookingStatus";
import { getBookingDay, type BookingDay } from "@/services/bookingDayService";
import { VipStar } from "./BookingChips";

/** Part des couverts pris ; rouge au-delà de la capacité. */
export function FillBar({ covers, capacity }: { covers: number; capacity: number }) {
  const ratio = capacity > 0 ? covers / capacity : 0;
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-zinc-200" aria-hidden="true">
      <span
        className={cn("block h-full rounded-full", ratio > 1 ? "bg-rose-500" : ratio >= 0.85 ? "bg-amber-500" : "bg-emerald-500")}
        style={{ width: `${Math.min(100, ratio * 100)}%` }}
      />
    </span>
  );
}

/** Sept jours côte à côte : remplissage de chaque service et ses réservations. */
export function WeekView({ dates, today }: { dates: string[]; today: string }) {
  const days = useQueries({
    queries: dates.map((date) => ({ queryKey: qk.reservations.day(date), queryFn: () => getBookingDay(date), staleTime: 30_000 })),
  });
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="grid h-full min-w-[980px] grid-cols-7 gap-2">
        {dates.map((date, i) => (
          <section key={date} aria-label={dayLabel(date)} className={cn("flex min-h-0 flex-col overflow-hidden rounded-lg border bg-card", date === today && "border-primary")}>
            <Link
              to={`/reservations/day?date=${date}`}
              className="flex items-baseline justify-between gap-2 border-b px-3 py-2 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <span className={cn("text-sm font-semibold first-letter:uppercase", date === today && "text-primary")}>{dayLabel(date).split(" ").slice(0, 2).join(" ")}</span>
            </Link>
            {days[i].isLoading ? (
              <Skeleton className="m-2 flex-1" />
            ) : days[i].data ? (
              <DayColumn day={days[i].data as BookingDay} />
            ) : (
              <p className="p-3 text-xs text-muted-foreground">Cette journée n'a pas pu être chargée.</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

export function DayColumn({ day }: { day: BookingDay }) {
  const services = servicesOf(day.services);
  const expected = day.bookings.filter(isExpected).sort((a, b) => a.booking_date_from - b.booking_date_from);
  if (services.length === 0 && expected.length === 0) {
    return <p className="p-3 text-xs text-muted-foreground">Fermé à la réservation</p>;
  }
  const groups = services.length ? services.map((s) => ({ service: s, bookings: expected.filter((b) => inService(b, s, day)) })) : [{ service: null, bookings: expected }];
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-2">
      {groups.map(({ service, bookings }) => {
        const { covers, unplaced } = summarize(bookings);
        return (
          <div key={service?.key ?? "all"}>
            <div className="space-y-1 px-1 pb-1.5">
              <p className="flex items-baseline justify-between gap-2 whitespace-nowrap text-xs">
                <span className="font-semibold">{service?.label ?? "Journée"}</span>
                <span className="text-muted-foreground">
                  <span className="text-sm font-semibold tabular-nums text-foreground">{covers}</span>
                  {service && service.capacity > 0 ? ` / ${service.capacity}` : ""}
                </span>
              </p>
              {service && service.capacity > 0 && <FillBar covers={covers} capacity={service.capacity} />}
              {unplaced > 0 && (
                <Link to={`/reservations/day?date=${day.date}&view=plan${service ? `&service=${service.key}` : ""}`} className="block text-xs font-medium text-orange-700 hover:underline">
                  {unplaced} à placer
                </Link>
              )}
            </div>
            <ul className="space-y-1">
              {bookings.map((b) => (
                <li key={b.booking_id}>
                  <Link
                    to={`/reservations/day?date=${day.date}${service ? `&service=${service.key}` : ""}&booking=${b.booking_id}`}
                    title={`${b.customer.name || "Client"}, ${b.party_size} couverts`}
                    className={cn("flex items-center gap-1 rounded-md border px-1.5 py-1 text-xs hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", bookingBlockClassName(b))}
                  >
                    <span className="font-semibold tabular-nums">{clock(b.booking_date_from, day.timezone)}</span>
                    <VipStar customer={b.customer} className="h-3 w-3" />
                    <span className="truncate">{b.customer.name || "Client"}</span>
                    <span className="ml-auto tabular-nums opacity-70">{b.party_size}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
