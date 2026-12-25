import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, Pencil, Phone, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { clock, dayLabel, durationLabel, isActive, isEditable, wallClock } from "@/lib/bookings/day";
import { freeOptions, holdersOf, isAutoPlaced, tableIdsOf, tableNames, type PlanContext } from "@/lib/bookings/tablePlan";
import { qk } from "@/lib/queryKeys";
import { BookingGuaranteePanel } from "@/components/reservations/BookingGuaranteePanel";
import { BookingHistoryPanel } from "@/components/reservations/BookingHistoryPanel";
import { bookingSourceLabel } from "@/components/reservations/bookingSourceLabels";
import {
  bookingErrorMessage,
  getBookingDay,
  setServiceTables,
  updateBookingCustomerProfile,
  type BookingDay,
  type DayBooking,
} from "@/services/bookingDayService";
import { getBookingById, type BookingDetail } from "@/services/reservationsService";
import { BookingStatusBadge, CustomerHabits } from "./BookingChips";
import { MoreActions, NextAction } from "./DayListView";
import type { BookingActions } from "./useBookingActions";
import { usePlanContext, type PlanRoom } from "./usePlanRoom";

interface BookingSheetProps {
  bookingId: string | null;
  /** Date de la réservation, si on la connaît déjà. */
  date?: string;
  room: PlanRoom;
  actions: BookingActions;
  onClose: () => void;
  onEdit: (booking: DayBooking, timezone: string) => void;
}

/** Fiche d'une réservation : tout ce que l'équipe peut voir et faire. */
export function BookingSheet({ bookingId, date, room, actions, onClose, onEdit }: BookingSheetProps) {
  return (
    <Sheet open={bookingId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto p-0 sm:max-w-lg">
        {bookingId && <SheetBody key={bookingId} bookingId={bookingId} date={date} room={room} actions={actions} onEdit={onEdit} />}
      </SheetContent>
    </Sheet>
  );
}

const TITLE = "Réservation";

/** Fiche minimale quand la réservation n'est pas dans la journée (carte en attente). */
const fromDetail = (d: BookingDetail): DayBooking => ({
  booking_id: d.booking_id,
  booking_number: d.booking_number,
  status: d.status,
  source: "",
  booking_date_from: d.booking_date_from,
  booking_date_to: d.booking_date_to || d.booking_date_from,
  party_size: d.party_size,
  comment: d.comment ?? "",
  customer: {
    customer_id: d.customer?.customer_id ?? "",
    name: d.customer?.customer_name ?? "",
    tel: d.customer?.customer_tel ?? "",
    email: d.customer?.customer_email ?? "",
    note: "",
    vip: false,
    visits: 0,
    no_shows: 0,
    cancellations: 0,
  },
  tables: d.locations ?? [],
  needs_placement: Boolean(d.needs_placement),
});

function SheetBody({ bookingId, date, room, actions, onEdit }: Omit<BookingSheetProps, "bookingId" | "onClose"> & { bookingId: string }) {
  const detail = useQuery({
    queryKey: qk.reservations.detail(bookingId),
    queryFn: () => getBookingById(bookingId),
    enabled: !date,
  });
  const timezone = (detail.data as { merchant?: { timezone?: string } } | undefined)?.merchant?.timezone || "Europe/Paris";
  const dayDate = date ?? (detail.data ? wallClock(detail.data.booking_date_from, timezone).date : undefined);
  const dayQuery = useQuery({
    queryKey: qk.reservations.day(dayDate ?? ""),
    queryFn: () => getBookingDay(dayDate as string),
    enabled: Boolean(dayDate),
  });
  const context = usePlanContext(room, dayQuery.data);
  const inDay = dayQuery.data?.bookings.find((b) => b.booking_id === bookingId);
  const booking = inDay ?? (dayQuery.isSuccess && detail.data ? fromDetail(detail.data) : undefined);
  const day: BookingDay | undefined = dayQuery.data;

  if (!booking || !day) {
    const failed = detail.isError || dayQuery.isError || (dayQuery.isSuccess && Boolean(date));
    return (
      <div className="space-y-3 p-6">
        <SheetHeader>
          <SheetTitle>{TITLE}</SheetTitle>
          <SheetDescription className="sr-only">Détail de la réservation</SheetDescription>
        </SheetHeader>
        {failed ? (
          <p className="text-sm text-muted-foreground">Cette réservation n'est plus à cette date. Retrouvez-la dans « Liste complète ».</p>
        ) : (
          [1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)
        )}
      </div>
    );
  }

  const tz = day.timezone;
  const duration = Math.round((booking.booking_date_to - booking.booking_date_from) / 60);
  return (
    <>
      <SheetHeader className="space-y-1 border-b px-6 pb-4 pt-6 text-left">
        <div className="flex flex-wrap items-center gap-2 pr-8">
          <SheetTitle className="text-xl">{booking.customer.name || "Client"}</SheetTitle>
          <BookingStatusBadge status={booking.status} />
        </div>
        <SheetDescription className="text-base text-foreground">
          {dayLabel(day.date)} à <span className="font-semibold tabular-nums">{clock(booking.booking_date_from, tz)}</span>, {booking.party_size} couvert
          {booking.party_size > 1 ? "s" : ""}
        </SheetDescription>
        <p className="text-sm text-muted-foreground">
          {duration > 0 && `${durationLabel(duration)}, jusqu'à ${clock(booking.booking_date_to, tz)}. `}
          N° {booking.booking_number}
          {booking.source && `, ${bookingSourceLabel(booking.source).toLowerCase()}`}
        </p>
      </SheetHeader>

      <div className="flex items-center gap-2 border-b px-6 py-3">
        <NextAction booking={booking} actions={actions} large />
        {isEditable(booking) && (
          <Button variant="outline" onClick={() => onEdit(booking, tz)}>
            <Pencil />
            Modifier
          </Button>
        )}
        <div className="ml-auto">
          <MoreActions booking={booking} actions={actions} onEdit={(b) => onEdit(b, tz)} />
        </div>
      </div>

      <div className="space-y-6 px-6 py-5">
        {booking.comment && (
          <section>
            <SectionTitle>Note de la réservation</SectionTitle>
            <p className="whitespace-pre-line text-sm">{booking.comment}</p>
          </section>
        )}
        {inDay && isActive(booking) && <TablesSection booking={booking} day={day} context={context} room={room} />}
        <CustomerSection key={booking.customer.note} booking={booking} timezone={tz} known={Boolean(inDay)} editable={Boolean(inDay) && day.customer_profile === true} />
        <BookingGuaranteePanel bookingId={booking.booking_id} />
        <BookingHistoryPanel bookingId={booking.booking_id} tableName={(id) => room.tables.find((t) => t.id === id)?.name} />
      </div>
    </>
  );
}

const SectionTitle = ({ children }: { children: string }) => <h3 className="mb-2 text-sm font-semibold">{children}</h3>;

function TablesSection({ booking, day, context, room }: { booking: DayBooking; day: BookingDay; context: PlanContext; room: PlanRoom }) {
  const queryClient = useQueryClient();
  const saved = tableIdsOf(booking);
  const savedKey = saved.join(",");
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<string[]>(saved);
  const [saving, setSaving] = useState(false);
  useEffect(() => setChosen(savedKey ? savedKey.split(",") : []), [savedKey]);

  const best = freeOptions({ party_size: booking.party_size, from: booking.booking_date_from, to: booking.booking_date_to, excludeId: booking.booking_id }, context)[0];
  const seats = chosen.reduce((sum, id) => sum + (room.tables.find((t) => t.id === id)?.seats ?? 0), 0);
  const closed = saved.filter((id) => day.closed_location_ids.includes(id));

  const save = async (ids: string[]) => {
    setSaving(true);
    try {
      await setServiceTables([{ booking_id: booking.booking_id, location_ids: ids }]);
      toast.success(ids.length ? `${booking.customer.name || "Client"} est sur ${tableNames(ids, room.tables)}.` : "Table retirée.");
      setOpen(false);
    } catch (error) {
      toast.error(bookingErrorMessage(error, "Les tables n'ont pas pu être enregistrées."));
    } finally {
      setSaving(false);
      void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
    }
  };

  return (
    <section>
      <SectionTitle>Table</SectionTitle>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm">
          {saved.length > 0 ? (
            <>
              <span className="font-medium">{tableNames(saved, room.tables)}</span>
              {isAutoPlaced(booking) && <span className="text-muted-foreground">, placée automatiquement</span>}
            </>
          ) : (
            <span className="text-muted-foreground">Pas encore de table</span>
          )}
        </p>
        {saved.length === 0 && best && !open && (
          <Button size="sm" disabled={saving} onClick={() => void save(best.tableIds)}>
            Mettre sur {tableNames(best.tableIds, room.tables)}
          </Button>
        )}
        {room.tables.length > 0 && (
          <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Fermer" : saved.length > 0 ? "Changer" : "Choisir"}
          </Button>
        )}
      </div>
      {closed.length > 0 && (
        <p className="mt-2 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-900">
          {tableNames(closed, room.tables)} {closed.length > 1 ? "sont fermées" : "est fermée"} à la réservation ce jour-là.
        </p>
      )}
      {open && (
        <div className="mt-3 space-y-3 rounded-lg border p-3">
          <div className="flex flex-wrap gap-1.5">
            {room.tables.map((t) => {
              const holder = holdersOf([t.id], booking, context.bookings)[0];
              const on = chosen.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={Boolean(holder) && !on}
                  aria-pressed={on}
                  title={holder ? `Prise par ${holder.customer.name || "un client"} à ${clock(holder.booking_date_from, day.timezone)}` : undefined}
                  onClick={() => setChosen((ids) => (on ? ids.filter((id) => id !== t.id) : [...ids, t.id]))}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
                    on && "border-primary bg-primary text-primary-foreground",
                  )}
                >
                  {t.name} <span className={on ? "opacity-80" : "text-muted-foreground"}>{t.seats} pl.</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className={cn("text-sm", chosen.length > 0 && seats < booking.party_size ? "text-amber-700" : "text-muted-foreground")}>
              {chosen.length === 0 ? "Aucune table choisie" : `${seats} place${seats > 1 ? "s" : ""} pour ${booking.party_size} couvert${booking.party_size > 1 ? "s" : ""}`}
            </p>
            <Button size="sm" disabled={saving || chosen.join(",") === savedKey} onClick={() => void save(chosen)}>
              {saving && <Loader2 className="animate-spin" />}
              Enregistrer
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

interface CustomerSectionProps {
  booking: DayBooking;
  timezone: string;
  /** Habitudes connues (réservation prise). */
  known: boolean;
  /** Note et VIP enregistrables. */
  editable: boolean;
}

function CustomerSection({ booking, timezone, known, editable }: CustomerSectionProps) {
  const queryClient = useQueryClient();
  const c = booking.customer;
  const [note, setNote] = useState(c.note);
  const [saving, setSaving] = useState(false);

  const save = async (profile: { note?: string; vip?: boolean }, done: string) => {
    setSaving(true);
    try {
      await updateBookingCustomerProfile(booking.booking_id, profile);
      toast.success(done);
      await queryClient.invalidateQueries({ queryKey: qk.reservations.all });
    } catch (error) {
      toast.error(bookingErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <SectionTitle>Client</SectionTitle>
      <div className="flex flex-wrap items-center gap-2">
        {c.tel && (
          <Button asChild size="sm" variant="outline">
            <a href={`tel:${c.tel}`}>
              <Phone />
              {c.tel}
            </a>
          </Button>
        )}
        {c.email && (
          <Button asChild size="sm" variant="outline" className="max-w-full">
            <a href={`mailto:${c.email}`}>
              <Mail />
              <span className="truncate">{c.email}</span>
            </a>
          </Button>
        )}
        {editable && (
          <Button
            size="sm"
            variant={c.vip ? "secondary" : "ghost"}
            aria-pressed={c.vip}
            disabled={saving}
            onClick={() => void save({ vip: !c.vip }, c.vip ? "Le client n'est plus noté VIP." : "Client noté VIP.")}
          >
            <Star className={cn(c.vip && "fill-amber-400 text-amber-500")} />
            VIP
          </Button>
        )}
      </div>
      {known && (
        <p className="mt-2">
          <CustomerHabits customer={c} />
          {c.last_visit ? <span className="text-xs text-muted-foreground"> · dernière venue le {dayLabel(wallClock(c.last_visit, timezone).date, true)}</span> : null}
        </p>
      )}
      {editable && (
        <div className="mt-3 space-y-2">
          <label htmlFor="customer-note" className="text-sm text-muted-foreground">
            Note de l'équipe, gardée pour ses prochaines venues
          </label>
          <Textarea id="customer-note" rows={2} maxLength={255} placeholder="Préfère la terrasse, client du midi…" value={note} onChange={(e) => setNote(e.target.value)} />
          {note.trim() !== c.note.trim() && (
            <Button size="sm" disabled={saving} onClick={() => void save({ note: note.trim() }, "Note enregistrée.")}>
              Enregistrer la note
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
