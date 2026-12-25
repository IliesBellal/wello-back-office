import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, CreditCard, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { qk } from "@/lib/queryKeys";
import { addDays, dayLabel, wallClock } from "@/lib/bookings/day";
import { GUARANTEES_TO_PROCESS_KEY } from "@/components/reservations/guaranteeTexts";
import { bookingGuaranteeService, formatCents, type GuaranteeToProcessItem } from "@/services/bookingGuaranteeService";
import { listBookings, type BookingListItemApi } from "@/services/reservationsService";
import type { BookingActions } from "./useBookingActions";

interface TodoStripProps {
  /** AAAA-MM-JJ, date du restaurant. */
  today: string;
  timezone: string;
  actions: BookingActions;
  onOpen: (bookingId: string, date: string) => void;
}

type Tab = "pending" | "guarantees";

/**
 * « À traiter », toutes dates confondues : demandes en attente de réponse et
 * absences dont les frais peuvent être prélevés. Rien à faire = rien à l'écran.
 */
export function TodoStrip({ today, timezone, actions, onOpen }: TodoStripProps) {
  const pending = useQuery({
    queryKey: qk.reservations.pending,
    queryFn: async () =>
      (
        await listBookings({
          status: ["pending"],
          dateFrom: today,
          dateTo: addDays(today, 366),
          sortBy: "booking_date_from",
          sortDir: "asc",
          page: 1,
          pageSize: 50,
        })
      ).data,
    refetchInterval: 60_000,
  });
  const guarantees = useQuery({ queryKey: GUARANTEES_TO_PROCESS_KEY, queryFn: bookingGuaranteeService.listToProcess, staleTime: 60_000, retry: false });
  return (
    <TodoStripContent
      requests={pending.data ?? []}
      guarantees={guarantees.data ?? []}
      timezone={timezone}
      actions={actions}
      onOpen={onOpen}
    />
  );
}

interface ContentProps extends Omit<TodoStripProps, "today"> {
  requests: BookingListItemApi[];
  guarantees: GuaranteeToProcessItem[];
  initialTab?: Tab;
}

export function TodoStripContent({ requests, guarantees, timezone, actions, onOpen, initialTab }: ContentProps) {
  const [tab, setTab] = useState<Tab | null>(initialTab ?? null);
  if (requests.length === 0 && guarantees.length === 0) return null;
  const shown = tab === "pending" && requests.length > 0 ? "pending" : tab === "guarantees" && guarantees.length > 0 ? "guarantees" : null;
  const toggle = (t: Tab) => setTab((current) => (current === t ? null : t));

  return (
    <section className="shrink-0 rounded-lg border border-amber-200 bg-amber-50 text-amber-950" aria-label="À traiter">
      <div className="flex flex-wrap items-center gap-x-2 px-2 py-1">
        {requests.length > 0 && (
          <Toggle icon={<Inbox className="h-4 w-4" />} open={shown === "pending"} onClick={() => toggle("pending")}>
            {requests.length} demande{requests.length > 1 ? "s" : ""} en attente de réponse
          </Toggle>
        )}
        {guarantees.length > 0 && (
          <Toggle icon={<CreditCard className="h-4 w-4" />} open={shown === "guarantees"} onClick={() => toggle("guarantees")}>
            {guarantees.length} absence{guarantees.length > 1 ? "s" : ""} ou annulation{guarantees.length > 1 ? "s" : ""} à facturer ou non
          </Toggle>
        )}
      </div>

      {shown === "pending" && (
        <ul className="max-h-64 divide-y divide-amber-200 overflow-y-auto border-t border-amber-200">
          {requests.map((r) => {
            const at = wallClock(r.booking_date_from, timezone);
            const action = { booking_id: r.booking_id, status: r.status, name: r.customer_name, guarantee_status: r.guarantee_status };
            return (
              <Line key={r.booking_id} onOpen={() => onOpen(r.booking_id, at.date)} name={r.customer_name} details={`${people(r.party_size)}, ${dayLabel(at.date)} à ${at.time}`}>
                <Button size="sm" disabled={actions.busyId === r.booking_id} onClick={() => actions.accept(action)}>
                  Accepter
                </Button>
                <Button size="sm" variant="outline" disabled={actions.busyId === r.booking_id} onClick={() => actions.askDeny(action)}>
                  Refuser
                </Button>
              </Line>
            );
          })}
        </ul>
      )}
      {shown === "guarantees" && (
        <ul className="max-h-64 divide-y divide-amber-200 overflow-y-auto border-t border-amber-200">
          {guarantees.map((g) => {
            const at = wallClock(Date.parse(g.start_at) / 1000, timezone);
            return (
              <Line
                key={g.booking_id}
                onOpen={() => onOpen(g.booking_id, at.date)}
                name={g.customer_name}
                details={`${g.late_cancellation ? "annulation tardive" : "absence"}, ${people(g.party_size)}, ${dayLabel(at.date)} à ${at.time}, jusqu'à ${formatCents(g.max_amount_cents)}`}
              >
                <Button size="sm" variant="outline" onClick={() => onOpen(g.booking_id, at.date)}>
                  Traiter
                </Button>
              </Line>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const people = (n: number): string => `${n} couvert${n > 1 ? "s" : ""}`;

function Toggle({ icon, open, onClick, children }: { icon: ReactNode; open: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {icon}
      {children}
      <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
    </button>
  );
}

function Line({ name, details, onOpen, children }: { name: string; details: string; onOpen: () => void; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm">
      <button type="button" className="min-w-0 flex-1 rounded text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onOpen}>
        <span className="font-medium">{name || "Client"}</span>, {details}
      </button>
      <div className="flex gap-2">{children}</div>
    </li>
  );
}
