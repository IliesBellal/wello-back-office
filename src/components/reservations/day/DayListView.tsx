import { CalendarClock, Check, MessageSquare, MoreHorizontal, Phone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { groupByTime, isClosed, isEditable } from "@/lib/bookings/day";
import { GuaranteeListBadge } from "@/components/reservations/GuaranteeListBadge";
import { bookingSourceLabel } from "@/components/reservations/bookingSourceLabels";
import type { BookingDay, DayBooking } from "@/services/bookingDayService";
import { BookingStatusBadge, CustomerHabits, TablesChip, VipStar } from "./BookingChips";
import { Empty } from "./TablePlanView";
import type { ActionBooking, BookingActions } from "./useBookingActions";

export const toAction = (b: DayBooking): ActionBooking => ({
  booking_id: b.booking_id,
  status: b.status,
  name: b.customer.name,
  guarantee_status: b.guarantee_status,
});

interface DayListViewProps {
  day: BookingDay;
  bookings: DayBooking[];
  searching: boolean;
  actions: BookingActions;
  onOpen: (booking: DayBooking) => void;
  onEdit: (booking: DayBooking) => void;
  onCreate: () => void;
}

/** Réservations du service, par heure d'arrivée, avec l'action suivante de chacune. */
export function DayListView({ day, bookings, searching, actions, onOpen, onEdit, onCreate }: DayListViewProps) {
  if (bookings.length === 0) {
    return searching ? (
      <Empty title="Aucune réservation ne correspond à cette recherche." />
    ) : (
      <Empty title="Aucune réservation" text="Les réservations en ligne et celles que vous ajoutez apparaîtront ici.">
        <Button onClick={onCreate}>Nouvelle réservation</Button>
      </Empty>
    );
  }
  return (
    <div className="min-h-0 flex-1 rounded-lg border bg-card pb-16 md:overflow-y-auto">
      {groupByTime(bookings, day.timezone).map((group) => (
        <section key={group.time} aria-label={`Arrivées à ${group.time}`}>
          <h2 className="z-10 flex items-baseline gap-3 border-b bg-muted px-4 py-1.5 md:sticky md:top-0">
            <span className="text-base font-semibold tabular-nums">{group.time}</span>
            <span className="text-sm text-muted-foreground">
              {group.covers} couvert{group.covers > 1 ? "s" : ""}
            </span>
          </h2>
          <ul className="divide-y">
            {group.bookings.map((b) => (
              <Row key={b.booking_id} booking={b} actions={actions} onOpen={onOpen} onEdit={onEdit} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Row({ booking: b, actions, onOpen, onEdit }: { booking: DayBooking; actions: BookingActions; onOpen: (b: DayBooking) => void; onEdit: (b: DayBooking) => void }) {
  return (
    <li className={cn("relative flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-accent/40 lg:grid lg:grid-cols-[2.25rem_minmax(0,1fr)_4.75rem_6.5rem_16.5rem] lg:gap-x-2 xl:grid-cols-[2.25rem_minmax(0,1fr)_7.5rem_10rem_17rem] xl:gap-x-4", (isClosed(b) || b.status === "no_show") && "opacity-60")}>
      {/* Toute la ligne ouvre la fiche ; les boutons passent au-dessus. */}
      <button
        type="button"
        className="absolute inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        aria-label={`Ouvrir la réservation de ${b.customer.name || "ce client"}`}
        onClick={() => onOpen(b)}
      />
      <span className="w-9 shrink-0 text-center text-lg font-semibold tabular-nums" aria-label={`${b.party_size} couverts`}>
        {b.party_size}
      </span>
      <div className="min-w-[180px] flex-1 lg:min-w-0">
        <p className="flex items-center gap-1.5 font-medium">
          <VipStar customer={b.customer} />
          <span className="truncate">{b.customer.name || "Client"}</span>
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <CustomerHabits customer={b.customer} />
          <span>{bookingSourceLabel(b.source)}</span>
        </p>
        {(b.comment || b.customer.note) && (
          <p className="mt-0.5 flex items-start gap-1 text-xs">
            <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="line-clamp-1">{[b.comment, b.customer.note].filter(Boolean).join(" · ")}</span>
          </p>
        )}
      </div>
      <div className="flex lg:min-w-0">
        <TablesChip booking={b} />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <BookingStatusBadge status={b.status} />
        <GuaranteeListBadge status={b.guarantee_status} />
      </div>
      <div className="relative ml-auto flex items-center justify-end gap-2">
        <NextAction booking={b} actions={actions} />
        <MoreActions booking={b} actions={actions} onOpen={onOpen} onEdit={onEdit} />
      </div>
    </li>
  );
}

/** L'action qui fait avancer la réservation. */
export function NextAction({ booking: b, actions, large }: { booking: DayBooking; actions: BookingActions; large?: boolean }) {
  const a = toAction(b);
  const busy = actions.busyId === b.booking_id;
  const size = large ? "default" : "sm";
  if (b.status === "pending") {
    return (
      <>
        <Button size={size} disabled={busy} onClick={() => actions.accept(a)}>
          <Check />
          Accepter
        </Button>
        <Button size={size} variant="outline" disabled={busy} onClick={() => actions.askDeny(a)}>
          <X />
          Refuser
        </Button>
      </>
    );
  }
  if (b.status === "confirmed" || b.status === "no_show") {
    return (
      <Button size={size} variant={large ? "default" : "outline"} disabled={busy} onClick={() => actions.seat(a)}>
        {b.status === "no_show" ? "Client arrivé" : "Installer"}
      </Button>
    );
  }
  if (b.status === "seated") {
    return (
      <Button size={size} variant={large ? "default" : "outline"} disabled={busy} onClick={() => actions.complete(a)}>
        Terminer
      </Button>
    );
  }
  return null;
}

export function MoreActions({
  booking: b,
  actions,
  onOpen,
  onEdit,
}: {
  booking: DayBooking;
  actions: BookingActions;
  /** Absent dans la fiche, déjà ouverte. */
  onOpen?: (b: DayBooking) => void;
  onEdit: (b: DayBooking) => void;
}) {
  const a = toAction(b);
  const canNoShow = b.status === "confirmed" || b.status === "seated";
  const canCancel = b.status === "confirmed" || b.status === "seated";
  if (!onOpen && !isEditable(b) && !canNoShow && !canCancel) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Autres actions">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onOpen && <DropdownMenuItem onSelect={() => onOpen(b)}>Ouvrir la fiche</DropdownMenuItem>}
        {isEditable(b) && (
          <DropdownMenuItem onSelect={() => onEdit(b)}>
            <CalendarClock className="mr-2 h-4 w-4" />
            Modifier
          </DropdownMenuItem>
        )}
        {b.customer.tel && (
          <DropdownMenuItem asChild>
            <a href={`tel:${b.customer.tel}`}>
              <Phone className="mr-2 h-4 w-4" />
              Appeler
            </a>
          </DropdownMenuItem>
        )}
        {(canNoShow || canCancel) && <DropdownMenuSeparator />}
        {canNoShow && <DropdownMenuItem onSelect={() => actions.askNoShow(a)}>Noter absent</DropdownMenuItem>}
        {canCancel && (
          <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => actions.askCancel(a)}>
            Annuler la réservation
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
