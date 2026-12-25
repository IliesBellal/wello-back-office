import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { PageContainer } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { toIsoDay } from "@/lib/pageFilters";
import { qk } from "@/lib/queryKeys";
import { dayLabel, isIsoDay } from "@/lib/bookings/day";
import { calendarDays, calendarTitle, shiftCalendar, type CalendarSpan } from "@/lib/bookings/calendar";
import { Segmented } from "@/components/reservations/day/Segmented";
import { Empty } from "@/components/reservations/day/TablePlanView";
import { FillBar, WeekView } from "@/components/reservations/day/WeekView";
import { getBookingCalendar, type CalendarDay } from "@/services/bookingDayService";

const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

/** Remplissage des jours à venir ; un clic ouvre la journée. */
export default function ReservationsCalendarPage() {
  const [params, setParams] = useSearchParams();
  const today = toIsoDay(new Date());
  const raw = params.get("date");
  const anchor = isIsoDay(raw) ? raw : today;
  const span: CalendarSpan = params.get("span") === "week" ? "week" : "month";
  const days = useMemo(() => calendarDays(anchor, span), [anchor, span]);
  const from = days[0];
  const to = days[days.length - 1];

  const query = useQuery({ queryKey: qk.reservations.calendar(from, to), queryFn: () => getBookingCalendar(from, to), enabled: span === "month" });
  const byDate = new Map((query.data ?? []).map((d) => [d.date, d]));

  const go = (date: string, nextSpan: CalendarSpan = span) => {
    const next = new URLSearchParams();
    if (date !== today) next.set("date", date);
    if (nextSpan === "week") next.set("span", "week");
    setParams(next, { replace: true });
  };

  return (
    <DashboardLayout>
      <PageContainer
        variant="workspace"
        header={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="icon" aria-label={span === "week" ? "Semaine précédente" : "Mois précédent"} onClick={() => go(shiftCalendar(anchor, span, -1))}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" aria-label={span === "week" ? "Semaine suivante" : "Mois suivant"} onClick={() => go(shiftCalendar(anchor, span, 1))}>
              <ChevronRight />
            </Button>
            <h1 className="px-2 text-xl font-semibold first-letter:uppercase sm:text-2xl">{calendarTitle(anchor, span)}</h1>
            {!days.includes(today) && (
              <Button variant="link" className="px-2" onClick={() => go(today)}>
                Aujourd'hui
              </Button>
            )}
            <Segmented<CalendarSpan>
              className="ml-auto"
              label="Période"
              value={span}
              onChange={(s) => go(anchor, s)}
              options={[
                { value: "week", label: "Semaine" },
                { value: "month", label: "Mois" },
              ]}
            />
          </div>
        }
      >
        {span === "week" ? (
          <WeekView dates={days} today={today} />
        ) : query.isError ? (
          <Empty title="Le calendrier n'a pas pu être chargé." text="Vérifiez votre connexion.">
            <Button variant="outline" onClick={() => void query.refetch()}>
              Réessayer
            </Button>
          </Empty>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <div className="flex h-full min-w-[760px] flex-col">
              <div className="grid grid-cols-7 gap-2 pb-2 text-sm font-medium text-muted-foreground">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="px-3">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid flex-1 auto-rows-fr grid-cols-7 gap-2">
                {days.map((date) =>
                  query.isLoading ? (
                    <Skeleton key={date} className="min-h-24" />
                  ) : (
                    <DayCell key={date} date={date} day={byDate.get(date)} today={today} outside={date.slice(0, 7) !== anchor.slice(0, 7)} />
                  ),
                )}
              </div>
            </div>
          </div>
        )}
      </PageContainer>
    </DashboardLayout>
  );
}

function DayCell({ date, day, today, outside }: { date: string; day: CalendarDay | undefined; today: string; outside: boolean }) {
  const covers = day?.covers ?? 0;
  const capacity = day?.capacity ?? 0;
  const closed = (day?.services ?? 0) === 0;
  return (
    <Link
      to={`/reservations/day?date=${date}`}
      aria-label={`${dayLabel(date)}, ${covers} couverts`}
      className={cn(
        "flex min-h-24 flex-col rounded-lg border bg-card p-3 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        date < today && "bg-card/60",
        outside && "opacity-50",
        date === today && "border-primary",
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <span className={cn("text-sm font-semibold tabular-nums", date === today && "flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-primary-foreground")}>{Number(date.slice(8))}</span>
        {date >= today && (
          <span className="flex flex-col items-end gap-1 whitespace-nowrap text-xs font-semibold">
            {(day?.pending ?? 0) > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">{day?.pending} en attente</span>}
            {(day?.needs_placement ?? 0) > 0 && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-orange-900">{day?.needs_placement} à placer</span>}
          </span>
        )}
      </span>
      <span className="mt-auto pt-2">
        {closed && covers === 0 ? (
          <span className="text-xs text-muted-foreground">Fermé à la réservation</span>
        ) : (
          <>
            <span className="block whitespace-nowrap">
              <span className="text-lg font-semibold tabular-nums">{covers}</span>
              <span className="text-xs text-muted-foreground">{capacity > 0 ? ` / ${capacity} couverts` : " couverts"}</span>
            </span>
            <span className="mt-1.5 block">
              <FillBar covers={covers} capacity={capacity} />
            </span>
          </>
        )}
      </span>
    </Link>
  );
}
