import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, Hourglass, LayoutGrid, List, Plus, Printer, Search } from "lucide-react";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { PageContainer } from "@/components/shared";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { toIsoDay } from "@/lib/pageFilters";
import { qk } from "@/lib/queryKeys";
import {
  ALL_DAY,
  addDays,
  apiDateTime,
  dayLabel,
  defaultServiceKey,
  inService,
  isClosed,
  isIsoDay,
  matchesSearch,
  minutesToClock,
  servicesOf,
  summarize,
  wallClock,
} from "@/lib/bookings/day";
import { printHtml, serviceSheetHtml } from "@/lib/bookings/serviceSheet";
import { tableNames } from "@/lib/bookings/tablePlan";
import { BookingFormDialog, type FormSeed } from "@/components/reservations/day/BookingFormDialog";
import { BookingSheet } from "@/components/reservations/day/BookingSheet";
import { DayListView } from "@/components/reservations/day/DayListView";
import { Segmented } from "@/components/reservations/day/Segmented";
import { Empty, TablePlanView } from "@/components/reservations/day/TablePlanView";
import { TimelineView, type MoveRequest } from "@/components/reservations/day/TimelineView";
import { TodoStrip } from "@/components/reservations/day/TodoStrip";
import { useBookingActions } from "@/components/reservations/day/useBookingActions";
import { usePlanEditor } from "@/components/reservations/day/usePlanEditor";
import { usePlanContext, usePlanRoom } from "@/components/reservations/day/usePlanRoom";
import { useWaitlist, WaitlistSheet } from "@/components/reservations/day/WaitlistSheet";
import { FillBar } from "@/components/reservations/day/WeekView";
import { bookingErrorCode, bookingErrorMessage, getBookingDay, rescheduleBooking } from "@/services/bookingDayService";
import { getBookingSettings } from "@/services/reservationsService";

type View = "list" | "plan" | "timeline";
const VIEWS: View[] = ["list", "plan", "timeline"];
const REFRESH_MS = 20_000;

/** Accueil des réservations : une journée, vue en liste, en salle ou en planning. */
export default function ReservationsDayPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [nowSeconds, setNowSeconds] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNowSeconds(Math.floor(Date.now() / 1000)), 60_000);
    return () => clearInterval(t);
  }, []);

  const settings = useQuery({ queryKey: qk.reservations.settings, queryFn: getBookingSettings, staleTime: 300_000 });
  const rawDate = params.get("date");
  // Fuseau du restaurant connu après le premier chargement ; avant, le jour du
  // navigateur.
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const today = wallClock(nowSeconds, timezone).date;
  const date = isIsoDay(rawDate) ? rawDate : today;
  const view = (VIEWS as string[]).includes(params.get("view") ?? "") ? (params.get("view") as View) : "list";

  const dayQuery = useQuery({
    queryKey: qk.reservations.day(date),
    queryFn: () => getBookingDay(date, queryClient.getQueryData(qk.reservations.day(date)) !== undefined),
    refetchInterval: REFRESH_MS,
  });
  const day = dayQuery.data;
  useEffect(() => {
    if (day?.timezone) setTimezone(day.timezone);
  }, [day?.timezone]);

  const services = useMemo(() => servicesOf(day?.services ?? []), [day?.services]);
  // Service choisi à la main, sinon celui qui compte à cette date.
  const rawService = params.get("service");
  const [autoService, setAutoService] = useState<{ date: string; key: string } | null>(null);
  useEffect(() => {
    if (day && autoService?.date !== day.date) setAutoService({ date: day.date, key: defaultServiceKey(day, Math.floor(Date.now() / 1000)) });
  }, [day, autoService?.date]);
  const serviceKey =
    rawService === ALL_DAY || services.some((s) => s.key === rawService) ? (rawService as string) : autoService?.date === date ? autoService.key : ALL_DAY;
  const service = services.find((s) => s.key === serviceKey) ?? null;

  const [search, setSearch] = useState("");
  const [showClosed, setShowClosed] = useState(false);
  const [form, setForm] = useState<FormSeed | null>(null);
  const [opened, setOpened] = useState<{ id: string; date: string } | null>(() => {
    const id = params.get("booking");
    return id ? { id, date } : null;
  });
  const [move, setMove] = useState<MoveRequest | null>(null);
  const [waitlistOpen, setWaitlistOpen] = useState(false);

  const room = usePlanRoom();
  const context = usePlanContext(room, day);
  const editor = usePlanEditor(date, room.tables);
  const actions = useBookingActions();
  const waitlistEnabled = settings.data?.waitlist_enabled === true;
  const waitlist = useWaitlist(waitlistEnabled);

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null) next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );
  const goTo = (d: string) => setParam({ date: d === today ? null : d, service: rawService === ALL_DAY ? ALL_DAY : null, booking: null });

  const ofService = useMemo(() => (day ? day.bookings.filter((b) => inService(b, service, day)) : []), [day, service]);
  const summary = summarize(ofService);
  const capacity = service ? service.capacity : services.reduce((sum, s) => sum + s.capacity, 0);
  const closedCount = ofService.filter(isClosed).length;
  const listed = ofService.filter((b) => (showClosed || search.trim() ? true : !isClosed(b)) && matchesSearch(b, search));

  const create = (seed: Partial<FormSeed> = {}) => setForm({ date, ...seed });

  return (
    <DashboardLayout>
      <PageContainer
        variant="workspace"
        // Téléphone : la page défile d'un bloc ; au-delà, chaque vue remplit l'écran.
        className="gap-3 max-md:flex-none"
        header={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <DateNav date={date} today={today} onChange={goTo} />
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {waitlistEnabled && (
                  <Button variant="outline" aria-label="Liste d'attente" title="Liste d'attente" onClick={() => setWaitlistOpen(true)}>
                    <Hourglass />
                    <span className="hidden xl:inline">Liste d'attente</span>
                    {(waitlist.data?.length ?? 0) > 0 && (
                      <span className="rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground">{waitlist.data?.length}</span>
                    )}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  className="max-md:hidden"
                  aria-label="Imprimer la feuille de service"
                  title="Imprimer la feuille de service"
                  disabled={!day}
                  onClick={() => day && printHtml(serviceSheetHtml(day, ofService, service))}
                >
                  <Printer />
                </Button>
                <Button onClick={() => create()}>
                  <Plus />
                  Nouvelle réservation
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              {services.length > 1 && (
                <Segmented
                  label="Service"
                  value={serviceKey}
                  onChange={(key) => setParam({ service: key })}
                  options={[...services.map((s) => ({ value: s.key, label: s.label, title: s.hours })), { value: ALL_DAY, label: "Journée" }]}
                />
              )}
              <Summary summary={summary} capacity={capacity} onUnplaced={() => setParam({ view: "plan" })} />
              <Segmented<View>
                className="md:ml-auto"
                label="Vue"
                value={view}
                onChange={(v) => setParam({ view: v === "list" ? null : v })}
                options={[
                  { value: "list", label: <><List className="hidden h-4 w-4 2xl:block" /> Liste</> },
                  { value: "plan", label: <><LayoutGrid className="hidden h-4 w-4 2xl:block" /> Plan de table</> },
                  { value: "timeline", label: <><CalendarRange className="hidden h-4 w-4 2xl:block" /> Planning</> },
                ]}
              />
            </div>
          </div>
        }
      >
        <TodoStrip today={today} timezone={timezone} actions={actions} onOpen={(id, d) => setOpened({ id, date: d })} />

        {dayQuery.isLoading ? (
          <Skeleton className="min-h-[320px] flex-1" />
        ) : !day ? (
          <Empty title="Les réservations n'ont pas pu être chargées." text="Vérifiez votre connexion.">
            <Button variant="outline" onClick={() => void dayQuery.refetch()}>
              Réessayer
            </Button>
          </Empty>
        ) : view === "plan" ? (
          <TablePlanView key={date} day={day} bookings={ofService} service={service} room={room} context={context} editor={editor} onOpen={(b) => setOpened({ id: b.booking_id, date })} />
        ) : view === "timeline" ? (
          <TimelineView
            day={day}
            bookings={ofService}
            service={service}
            room={room}
            context={context}
            editor={editor}
            nowSeconds={nowSeconds}
            onOpen={(b) => setOpened({ id: b.booking_id, date })}
            onMove={setMove}
            onCreateAt={(minutes, tableId) => create({ time: minutesToClock(minutes), tableId: tableId ?? undefined })}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input className="h-9 pl-9" aria-label="Chercher un client" placeholder="Nom ou téléphone" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              {closedCount > 0 && !search.trim() && (
                <Button variant="ghost" size="sm" onClick={() => setShowClosed((v) => !v)}>
                  {showClosed ? "Masquer les annulées" : `Voir ${closedCount} annulée${closedCount > 1 ? "s" : ""}`}
                </Button>
              )}
            </div>
            <DayListView
              day={day}
              bookings={listed}
              searching={search.trim() !== ""}
              actions={actions}
              onOpen={(b) => setOpened({ id: b.booking_id, date })}
              onEdit={(booking) => setForm({ booking, date })}
              onCreate={() => create()}
            />
          </>
        )}
      </PageContainer>

      <BookingSheet
        bookingId={opened?.id ?? null}
        date={opened?.date}
        room={room}
        actions={actions}
        onClose={() => {
          setOpened(null);
          if (params.get("booking")) setParam({ booking: null });
        }}
        onEdit={(booking) => setForm({ booking, date: opened?.date ?? date })}
      />
      {form && (
        <BookingFormDialog
          seed={form}
          timezone={timezone}
          room={room}
          onClose={() => setForm(null)}
          onSaved={(id, d) => {
            if (opened) setOpened({ id, date: d });
            if (d !== date) goTo(d);
          }}
        />
      )}
      {move && day && (
        <MoveDialog
          request={move}
          date={day.date}
          tables={move.tableIds ? tableNames(move.tableIds, room.tables) : ""}
          onClose={() => setMove(null)}
          onDone={() => void queryClient.invalidateQueries({ queryKey: qk.reservations.all })}
        />
      )}
      <WaitlistSheet open={waitlistOpen} onClose={() => setWaitlistOpen(false)} />
      {actions.dialogs}
    </DashboardLayout>
  );
}

function DateNav({ date, today, onChange }: { date: string; today: string; onChange: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [y, m, d] = date.split("-").map(Number);
  const relative = date === today ? "Aujourd'hui" : date === addDays(today, 1) ? "Demain" : date === addDays(today, -1) ? "Hier" : "";
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" aria-label="Jour précédent" onClick={() => onChange(addDays(date, -1))}>
        <ChevronLeft />
      </Button>
      <Button variant="outline" size="icon" aria-label="Jour suivant" onClick={() => onChange(addDays(date, 1))}>
        <ChevronRight />
      </Button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="h-auto gap-2 px-3 py-1">
            <h1 className="text-xl font-semibold first-letter:uppercase sm:text-2xl">{dayLabel(date)}</h1>
            {relative && <span className="hidden text-sm font-normal text-muted-foreground xl:inline">{relative}</span>}
            <CalendarDays className="text-muted-foreground max-sm:hidden" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            selected={new Date(y, m - 1, d)}
            defaultMonth={new Date(y, m - 1, d)}
            onSelect={(value) => {
              if (value) onChange(toIsoDay(value));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
      {date !== today && (
        <Button variant="link" className="px-2" onClick={() => onChange(today)}>
          Aujourd'hui
        </Button>
      )}
    </div>
  );
}

function Summary({ summary, capacity, onUnplaced }: { summary: ReturnType<typeof summarize>; capacity: number; onUnplaced: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <div className="flex items-center gap-3">
        <p>
          <span className="text-lg font-semibold tabular-nums">{summary.covers}</span>
          <span className="text-muted-foreground">
            {capacity > 0 ? ` / ${capacity}` : ""} couverts
            {summary.seatedCovers > 0 && `, dont ${summary.seatedCovers} installé${summary.seatedCovers > 1 ? "s" : ""}`}
          </span>
        </p>
        {capacity > 0 && (
          <div className="hidden w-20 xl:block">
            <FillBar covers={summary.covers} capacity={capacity} />
          </div>
        )}
      </div>
      <p className="hidden text-muted-foreground xl:block">
        {summary.bookings} réservation{summary.bookings > 1 ? "s" : ""}
      </p>
      {summary.unplaced > 0 && (
        <button
          type="button"
          onClick={onUnplaced}
          className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-900 hover:bg-orange-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {summary.unplaced} à placer
        </button>
      )}
    </div>
  );
}

interface MoveDialogProps {
  request: MoveRequest;
  date: string;
  tables: string;
  onClose: () => void;
  onDone: () => void;
}

/** Confirme un changement d'heure fait au planning. */
function MoveDialog({ request, date, tables, onClose, onDone }: MoveDialogProps) {
  const { booking, start, tableIds } = request;
  const [saving, setSaving] = useState(false);
  const [full, setFull] = useState(false);
  const duration = Math.round((booking.booking_date_to - booking.booking_date_from) / 60);
  const name = booking.customer.name || "Client";

  const save = async () => {
    setSaving(true);
    try {
      await rescheduleBooking(booking.booking_id, {
        start: apiDateTime(date, start),
        end: apiDateTime(date, start + duration),
        locationIds: tableIds,
        force: full || undefined,
      });
      toast.success(`${name} arrive maintenant à ${minutesToClock(start)}.`);
      onDone();
      onClose();
    } catch (error) {
      if (bookingErrorCode(error) === "slot_unavailable" && !full) setFull(true);
      else {
        toast.error(bookingErrorMessage(error, "L'heure n'a pas pu être changée."));
        onDone();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Déplacer {name} à {minutesToClock(start)} ?
          </AlertDialogTitle>
          <AlertDialogDescription>
            {tables && `Table ${tables}. `}
            {booking.customer.tel || booking.customer.email ? "Le client est prévenu du nouvel horaire." : "Ce client n'a laissé ni téléphone ni e-mail : prévenez-le vous-même."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {full && (
          <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            Ce créneau est complet ou en dehors des heures de réservation. Vous pouvez l'enregistrer quand même.
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>Retour</AlertDialogCancel>
          <Button disabled={saving} onClick={() => void save()}>
            {saving ? "Un instant…" : full ? "Déplacer quand même" : "Déplacer"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
