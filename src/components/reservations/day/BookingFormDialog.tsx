import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { apiDateTime, dayLabel, durationLabel, secondsOf, minutesOfDay, wallClock } from "@/lib/bookings/day";
import { durationFor, durationOptions, endLabel, formErrors, slotGroups, timeToMinutes, type FormValues } from "@/lib/bookings/form";
import { freeOptions, isAutoPlaced, tableIdsOf, tableNames } from "@/lib/bookings/tablePlan";
import { qk } from "@/lib/queryKeys";
import {
  bookingErrorCode,
  bookingErrorMessage,
  createBooking,
  getBookingDay,
  rescheduleBooking,
  type DayBooking,
} from "@/services/bookingDayService";
import { searchCustomers, type Customer } from "@/services/customersService";
import { getBookingAvailability, getBookingSettings } from "@/services/reservationsService";
import { usePlanContext, type PlanRoom } from "./usePlanRoom";

/** Point de départ du formulaire. */
export interface FormSeed {
  /** Réservation à modifier ; absente = nouvelle. */
  booking?: DayBooking;
  date: string;
  /** « HH:MM » */
  time?: string;
  tableId?: string;
}

interface BookingFormDialogProps {
  seed: FormSeed;
  timezone: string;
  room: PlanRoom;
  onClose: () => void;
  /** Réservation enregistrée, à sa date. */
  onSaved: (bookingId: string, date: string) => void;
}

const PARTY_SIZES = [1, 2, 3, 4, 5, 6, 7, 8];
const KEEP = "keep";
const LATER = "later";

const customerName = (c: Customer): string => c.customer_name || [c.first_name, c.last_name].filter(Boolean).join(" ") || "Client";

function useDebounced(value: string, ms = 300): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * Réservation prise au téléphone, dans l'ordre de l'appel : combien, quand,
 * qui. L'établissement peut dépasser un créneau complet, après un
 * avertissement ; en ligne, jamais.
 */
export function BookingFormDialog({ seed, timezone, room, onClose, onSaved }: BookingFormDialogProps) {
  const editing = seed.booking;
  const queryClient = useQueryClient();
  const [partySize, setPartySize] = useState(editing?.party_size ?? 2);
  const [date, setDate] = useState(seed.date);
  const [time, setTime] = useState(editing ? wallClock(editing.booking_date_from, timezone).time : (seed.time ?? ""));
  const [duration, setDuration] = useState<number | null>(
    editing ? Math.max(15, Math.round((editing.booking_date_to - editing.booking_date_from) / 60)) : null,
  );
  const [table, setTable] = useState(editing ? KEEP : (seed.tableId ?? LATER));
  const [name, setName] = useState(editing?.customer.name ?? "");
  const [tel, setTel] = useState(editing?.customer.tel ?? "");
  const [email, setEmail] = useState(editing?.customer.email ?? "");
  const [comment, setComment] = useState(editing?.comment ?? "");
  const [customerId, setCustomerId] = useState<string | undefined>(editing?.customer.customer_id);
  const [lookup, setLookup] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refusedAsFull, setRefusedAsFull] = useState(false);

  const settings = useQuery({ queryKey: qk.reservations.settings, queryFn: getBookingSettings, staleTime: 300_000 });
  const availability = useQuery({ queryKey: qk.reservations.availability(date), queryFn: () => getBookingAvailability(date) });
  const dayQuery = useQuery({ queryKey: qk.reservations.day(date), queryFn: () => getBookingDay(date) });
  const context = usePlanContext(room, dayQuery.data);

  const term = useDebounced(lookup.trim());
  const suggestions = useQuery({
    queryKey: ["customers", "booking-lookup", term],
    queryFn: () => searchCustomers(term),
    enabled: !editing && term.length >= 3,
    retry: false,
  });

  const minutes = duration ?? durationFor(partySize, settings.data?.duration_rules ?? [], settings.data?.default_booking_duration ?? 90);
  const groups = useMemo(
    () => slotGroups(availability.data?.booking_slots ?? [], dayQuery.data?.services ?? [], date),
    [availability.data, dayQuery.data?.services, date],
  );

  // Places libres à l'heure choisie, sans compter la réservation modifiée.
  const start = timeToMinutes(time);
  const slot = groups.flatMap((g) => g.slots).find((s) => s.time === time);
  const sameDay = editing && wallClock(editing.booking_date_from, timezone).date === date;
  const own =
    editing && sameDay && dayQuery.data
      ? start >= minutesOfDay(editing.booking_date_from, date, timezone) && start < minutesOfDay(editing.booking_date_to, date, timezone)
        ? editing.party_size
        : 0
      : 0;
  const remaining = slot ? slot.remaining + own : null;
  const full = refusedAsFull || (remaining !== null && remaining < partySize);
  useEffect(() => setRefusedAsFull(false), [date, time, partySize]);

  const values: FormValues = { name, tel, email, partySize, date, time };
  const errors = submitted ? formErrors(values) : {};
  const moved =
    editing !== undefined &&
    (apiDateTime(date, start) !== `${wallClock(editing.booking_date_from, timezone).date} ${wallClock(editing.booking_date_from, timezone).time}:00` ||
      partySize !== editing.party_size);

  // Tables libres au créneau choisi. L'heure de l'API est retrouvée à partir
  // d'une réservation du jour ou, à défaut, du fuseau du restaurant.
  const slotSeconds = time ? secondsOf(date, start, timezone) : 0;
  const options = slotSeconds
    ? freeOptions({ party_size: partySize, from: slotSeconds, to: slotSeconds + minutes * 60, excludeId: editing?.booking_id }, context).slice(0, 40)
    : [];
  const tableValue = table === KEEP || table === LATER || options.some((o) => o.tableIds.join(",") === table) ? table : editing ? KEEP : LATER;
  const automatic = dayQuery.data?.table_mode === "tables";

  const pick = (c: Customer) => {
    setCustomerId(c.id);
    setName(customerName(c));
    if (c.phone) setTel(c.phone);
    if (c.email) setEmail(c.email);
    setLookup("");
  };

  const submit = async () => {
    setSubmitted(true);
    if (Object.keys(formErrors(values)).length > 0) return;
    setSaving(true);
    const customer = {
      customer_id: customerId,
      customer_name: name.trim(),
      customer_tel: tel.trim() || undefined,
      customer_email: email.trim() || undefined,
    };
    const locationIds = tableValue === KEEP || tableValue === LATER ? undefined : tableValue.split(",");
    try {
      if (editing) {
        const c = editing.customer;
        const customerChanged = customer.customer_name !== c.name || (customer.customer_tel ?? "") !== c.tel || (customer.customer_email ?? "") !== c.email;
        await rescheduleBooking(editing.booking_id, {
          start: apiDateTime(date, start),
          end: apiDateTime(date, start + minutes),
          partySize,
          comment: comment.trim(),
          customer: customerChanged ? customer : undefined,
          locationIds: tableValue === LATER ? [] : locationIds,
          force: full || undefined,
        });
        toast.success(`${customer.customer_name} : réservation modifiée.`);
        onSaved(editing.booking_id, date);
      } else {
        const created = await createBooking({
          start: apiDateTime(date, start),
          end: apiDateTime(date, start + minutes),
          partySize,
          comment: comment.trim() || undefined,
          customer,
          locationIds,
        });
        toast.success(`${customer.customer_name} : réservation enregistrée le ${dayLabel(date)} à ${time}.`);
        onSaved(created.booking_id, date);
      }
      void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
      onClose();
    } catch (error) {
      if (bookingErrorCode(error) === "slot_unavailable") setRefusedAsFull(true);
      else toast.error(bookingErrorMessage(error, "La réservation n'a pas pu être enregistrée."));
      void queryClient.invalidateQueries({ queryKey: qk.reservations.all });
    } finally {
      setSaving(false);
    }
  };

  const informed = [tel.trim() && settings.data?.sms_enabled ? "SMS" : "", email.trim() && settings.data?.email_enabled !== false ? "e-mail" : ""].filter(Boolean);

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="flex max-h-[92vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{editing ? `Modifier la réservation de ${editing.customer.name || "ce client"}` : "Nouvelle réservation"}</DialogTitle>
          <DialogDescription className="sr-only">Couverts, date, heure, client et table.</DialogDescription>
        </DialogHeader>

        <form
          id="booking-form"
          className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-5 sm:grid-cols-[1fr_180px]">
            <Field label="Couverts" htmlFor="booking-party" error={errors.partySize}>
              <div className="flex flex-wrap gap-1">
                {PARTY_SIZES.map((n) => (
                  <Pill key={n} className="min-w-9 px-2" selected={partySize === n} onClick={() => setPartySize(n)}>
                    {n}
                  </Pill>
                ))}
                <Input
                  id="booking-party"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  aria-label="Autre nombre de couverts"
                  placeholder="Plus"
                  className={cn("h-10 w-[72px]", partySize > 8 && "border-primary ring-1 ring-primary")}
                  value={partySize > 8 ? partySize : ""}
                  onChange={(e) => setPartySize(Math.max(0, Math.floor(Number(e.target.value))) || 0)}
                />
              </div>
            </Field>
            <Field label="Date">
              <DatePicker value={date} onDateChange={(d) => d && setDate(d)} />
            </Field>
          </div>

          <Field label="Heure d'arrivée" htmlFor="booking-time" error={errors.time}>
            {availability.isLoading || dayQuery.isLoading ? (
              <Skeleton className="h-20" />
            ) : (
              <div className="space-y-3">
                {groups.length === 0 && (
                  <p className="text-sm text-muted-foreground">Le restaurant ne prend pas de réservation ce jour-là. Vous pouvez saisir une heure vous-même.</p>
                )}
                {groups.map((g) => (
                  <div key={g.label}>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">{g.label}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {g.slots.map((s) => {
                        const left = s.remaining;
                        const short = left < partySize;
                        return (
                          <Pill
                            key={s.time}
                            selected={time === s.time}
                            onClick={() => setTime(s.time)}
                            className={cn("flex-col gap-0 px-2.5", short && time !== s.time && "border-dashed bg-muted text-muted-foreground")}
                            title={left === 0 ? "Complet" : `${left} place${left > 1 ? "s" : ""} libre${left > 1 ? "s" : ""}`}
                          >
                            <span className="tabular-nums">{s.time}</span>
                            <span className={cn("text-[11px] font-normal leading-tight", time === s.time ? "text-primary-foreground/80" : "text-muted-foreground")}>
                              {left === 0 ? "complet" : `${left} pl.`}
                            </span>
                          </Pill>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Label htmlFor="booking-time" className="font-normal">
                    Autre heure
                  </Label>
                  <Input id="booking-time" type="time" step={300} className="h-9 w-28" value={slot ? "" : time} onChange={(e) => setTime(e.target.value)} />
                  <Label htmlFor="booking-duration" className="ml-2 font-normal">
                    Durée
                  </Label>
                  <Select value={String(minutes)} onValueChange={(v) => setDuration(Number(v))}>
                    <SelectTrigger id="booking-duration" className="h-9 w-28">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {durationOptions(minutes).map((d) => (
                        <SelectItem key={d} value={String(d)}>
                          {durationLabel(d)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {time && <span>jusqu'à {endLabel(time, minutes)}</span>}
                </div>
              </div>
            )}
            {full && time && (
              <p role="alert" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                {remaining !== null
                  ? `Ce créneau est complet : ${remaining} place${remaining > 1 ? "s" : ""} libre${remaining > 1 ? "s" : ""} pour ${partySize} couverts. `
                  : "Ce créneau est complet ou en dehors des heures de réservation. "}
                Vous pouvez l'enregistrer quand même ; vos clients, eux, ne le peuvent pas en ligne.
              </p>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Téléphone" htmlFor="booking-tel" error={errors.tel}>
              <Input
                id="booking-tel"
                type="tel"
                autoComplete="off"
                value={tel}
                onChange={(e) => {
                  setTel(e.target.value);
                  if (!editing) {
                    setCustomerId(undefined);
                    setLookup(e.target.value);
                  }
                }}
              />
            </Field>
            <Field label="Nom" htmlFor="booking-name" error={errors.name}>
              <Input
                id="booking-name"
                autoComplete="off"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editing && !customerId) setLookup(e.target.value);
                }}
              />
            </Field>
            {!editing && term.length >= 3 && lookup && (suggestions.data?.length ?? 0) > 0 && (
              <ul className="space-y-1 rounded-lg border p-1 sm:col-span-2" aria-label="Clients trouvés">
                {(suggestions.data ?? []).slice(0, 4).map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => pick(c)}
                      className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <UserRound className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      <span className="font-medium">{customerName(c)}</span>
                      <span className="text-muted-foreground">{c.phone}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Field label="E-mail (facultatif)" htmlFor="booking-email" error={errors.email}>
              <Input id="booking-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Table" htmlFor="booking-table">
              <Select value={tableValue} onValueChange={setTable}>
                <SelectTrigger id="booking-table">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {editing && (
                    <SelectItem value={KEEP}>
                      {editing.tables.length > 0
                        ? `${tableNames(tableIdsOf(editing), room.tables)}${isAutoPlaced(editing) ? ", automatique" : ""}`
                        : "Sans table pour l'instant"}
                    </SelectItem>
                  )}
                  {(!editing || editing.tables.length > 0) && (
                    <SelectItem value={LATER}>{automatic ? "Choisie automatiquement" : "À choisir plus tard"}</SelectItem>
                  )}
                  {options.map((o) => (
                    <SelectItem key={o.tableIds.join(",")} value={o.tableIds.join(",")}>
                      {tableNames(o.tableIds, room.tables)}, {o.seats} places
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field label="Note (facultatif)" htmlFor="booking-comment">
            <Textarea id="booking-comment" rows={2} placeholder="Chaise haute, anniversaire, terrasse…" value={comment} onChange={(e) => setComment(e.target.value)} />
          </Field>
        </form>

        <DialogFooter className="items-center gap-2 border-t px-6 py-4 sm:justify-between">
          <p className="text-xs text-muted-foreground">
            {informed.length > 0 && (!editing || moved) && `Le client est prévenu par ${informed.join(" et ")}.`}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
              Retour
            </Button>
            <Button type="submit" form="booking-form" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              {full && time ? "Enregistrer quand même" : "Enregistrer"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Pill({ selected, onClick, className, title, children }: { selected: boolean; onClick: () => void; className?: string; title?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 min-w-10 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/50",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Field({ label, htmlFor, error, children }: { label: string; htmlFor?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
