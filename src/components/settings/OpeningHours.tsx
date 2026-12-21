import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChoiceCard } from "@/components/shared/ChoiceCard";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertTriangle, CalendarClock, Clock, Copy, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { hasModuleAccess } from "@/lib/moduleAccess";
import { getBookingsOutsideOpening, type OutsideOpeningResult } from "@/services/reservationsService";
import { HourOfOperation, HourOfOperationPayload } from "@/types/settings";
import {
  DAYS_OF_WEEK,
  buildDaySchedules,
  defaultSlot,
  toInputTime,
  toPayload,
  type DaySchedule,
  type Slot,
} from "./openingHoursPayload";

type OpeningHoursProps = {
  hours: HourOfOperation[];
  isSaving: boolean;
  onCreateHour: (payload: HourOfOperationPayload) => Promise<HourOfOperation | null>;
  onUpdateHour: (hourId: string, payload: HourOfOperationPayload) => Promise<HourOfOperation | null>;
  onDeleteHour: (hourId: string) => Promise<boolean>;
  onSaved?: () => Promise<void> | void;
};

// "2026-12-24 20:00" → "jeu. 24 déc. à 20:00"
const formatOutsideStart = (value: string): string => {
  const [date, time] = value.split(" ");
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  const day = parsed.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  return `${day} à ${time}`;
};

export const OpeningHours = ({
  hours,
  isSaving,
  onCreateHour,
  onUpdateHour,
  onDeleteHour,
  onSaved,
}: OpeningHoursProps) => {
  const { authData } = useAuth();
  const hasBookings = hasModuleAccess(authData, "bookings");
  const [schedules, setSchedules] = useState<DaySchedule[]>(() => buildDaySchedules(hours));
  const [isPersisting, setIsPersisting] = useState(false);
  const [outside, setOutside] = useState<OutsideOpeningResult | null>(null);

  useEffect(() => {
    setSchedules(buildDaySchedules(hours));
  }, [hours]);

  const isBusy = isSaving || isPersisting;

  const setDaySlots = (day: number, slots: Slot[]) => {
    setSchedules((prev) => prev.map((schedule) => (
      schedule.day === day ? { ...schedule, slots } : schedule
    )));
  };

  const handleToggleDay = (day: number, checked: boolean) => {
    setSchedules((prev) => prev.map((schedule) => {
      if (schedule.day !== day) return schedule;
      if (checked && schedule.slots.length === 0) {
        return { ...schedule, enabled: true, slots: [defaultSlot()] };
      }
      return { ...schedule, enabled: checked };
    }));
  };

  const handleAddSlot = (day: number) => {
    const schedule = schedules.find((item) => item.day === day);
    if (!schedule) return;
    setDaySlots(day, [...schedule.slots, defaultSlot(schedule.slots[schedule.slots.length - 1])]);
  };

  const handleRemoveSlot = (day: number, slotIndex: number) => {
    const schedule = schedules.find((item) => item.day === day);
    if (!schedule) return;
    setDaySlots(day, schedule.slots.filter((_, index) => index !== slotIndex));
  };

  const handleSlotChange = (
    day: number,
    slotIndex: number,
    field: "hour_from" | "hour_to",
    value: string,
  ) => {
    setSchedules((prev) => prev.map((schedule) => {
      if (schedule.day !== day) return schedule;
      return {
        ...schedule,
        slots: schedule.slots.map((slot, index) => (
          index === slotIndex ? { ...slot, [field]: value } : slot
        )),
      };
    }));
  };

  const handleCopyToAll = (sourceDay: number) => {
    const source = schedules.find((item) => item.day === sourceDay);
    if (!source || source.slots.length === 0) return;

    setSchedules((prev) => prev.map((schedule) => {
      if (schedule.day === sourceDay) return schedule;
      return {
        ...schedule,
        enabled: true,
        slots: source.slots.map((slot) => ({
          hour_from: slot.hour_from,
          hour_to: slot.hour_to,
          booking: slot.booking,
        })),
      };
    }));
  };

  // Réservations à venir hors des nouveaux horaires : signalées, jamais
  // annulées (le restaurateur décide).
  const checkOutsideBookings = async () => {
    if (!hasBookings) return;
    try {
      const result = await getBookingsOutsideOpening();
      setOutside(result.bookings.length > 0 ? result : null);
    } catch {
      setOutside(null);
    }
  };

  const handleSave = async () => {
    for (const schedule of schedules) {
      if (!schedule.enabled) continue;
      for (const slot of schedule.slots) {
        const dayLabel = DAYS_OF_WEEK.find((d) => d.value === schedule.day)?.label ?? "";
        if (!slot.hour_from || !slot.hour_to) {
          toast({
            title: "Validation",
            description: `Renseignez les horaires pour ${dayLabel}.`,
            variant: "destructive",
          });
          return;
        }
        if (slot.hour_from >= slot.hour_to) {
          toast({
            title: "Validation",
            description: `L'heure d'ouverture doit être avant l'heure de fermeture (${dayLabel}).`,
            variant: "destructive",
          });
          return;
        }
      }
    }

    setIsPersisting(true);
    try {
      const originalById = new Map<string, HourOfOperation>();
      hours.filter((hour) => hour.enabled).forEach((hour) => originalById.set(hour.id, hour));

      const retainedIds = new Set<string>();
      schedules.forEach((schedule) => {
        if (!schedule.enabled) return;
        schedule.slots.forEach((slot) => {
          if (slot.id) retainedIds.add(slot.id);
        });
      });

      const idsToDelete = Array.from(originalById.keys()).filter((id) => !retainedIds.has(id));
      let changeCount = idsToDelete.length;
      let createdWithoutBooking = 0;

      await Promise.all(idsToDelete.map((id) => onDeleteHour(id)));

      for (const schedule of schedules) {
        if (!schedule.enabled) continue;
        for (const slot of schedule.slots) {
          const payload = toPayload(schedule.day, slot, !slot.id);

          if (slot.id) {
            const original = originalById.get(slot.id);
            const changed = !original
              || original.day_of_week_from !== schedule.day
              || original.day_of_week_to !== schedule.day
              || toInputTime(original.hour_from) !== slot.hour_from
              || toInputTime(original.hour_to) !== slot.hour_to;

            if (changed) {
              changeCount += 1;
              await onUpdateHour(slot.id, payload);
            }
          } else {
            changeCount += 1;
            if (!slot.booking) createdWithoutBooking += 1;
            await onCreateHour(payload);
          }
        }
      }

      if (changeCount === 0) {
        toast({ title: "Aucune modification à enregistrer" });
      } else {
        await onSaved?.();
        if (hasBookings && createdWithoutBooking > 0) {
          toast({
            title: "Nouvelles plages sans places de réservation",
            description: "Réglez leurs places dans Réservations › Paramètres › Créneaux pour y accepter des réservations.",
          });
        }
        await checkOutsideBookings();
      }
    } finally {
      setIsPersisting(false);
    }
  };

  return (
    <div className="space-y-3">
      {hasBookings && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
          <p className="text-sm text-muted-foreground">
            Les places et les heures de réservation se règlent dans les paramètres de réservation.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/reservations/settings#creneaux">
              <CalendarClock className="mr-2 h-4 w-4" />
              Modifier les créneaux de réservation
            </Link>
          </Button>
        </div>
      )}

      {outside && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            {outside.bookings.length === 1
              ? "1 réservation à venir est en dehors des nouveaux horaires"
              : `${outside.bookings.length}${outside.truncated ? "+" : ""} réservations à venir sont en dehors des nouveaux horaires`}
          </AlertTitle>
          <AlertDescription>
            <p className="mb-2">Elles ne sont ni annulées ni déplacées : prévenez les clients ou gardez-les.</p>
            <ul className="space-y-1 text-sm">
              {outside.bookings.slice(0, 10).map((booking) => (
                <li key={booking.booking_id}>
                  {formatOutsideStart(booking.start)} · {booking.party_size} pers. · {booking.customer_name || "Client sans nom"}
                </li>
              ))}
            </ul>
            {outside.bookings.length > 10 && (
              <p className="mt-1 text-sm">… et {outside.bookings.length - 10} autre(s).</p>
            )}
            <Button variant="link" size="sm" className="h-auto px-0" asChild>
              <Link to="/reservations">Voir les réservations</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {schedules.map((schedule) => {
        const dayLabel = DAYS_OF_WEEK.find((d) => d.value === schedule.day)?.label ?? "";

        return (
          <ChoiceCard
            key={schedule.day}
            checked={schedule.enabled}
            disabled={isBusy}
            onCheckedChange={(checked) => handleToggleDay(schedule.day, checked)}
            title={dayLabel}
            trailing={
              !schedule.enabled && <span className="text-sm leading-5 text-muted-foreground">Fermé</span>
            }
            action={
              schedule.enabled && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-auto gap-1 px-2 py-1 text-xs text-primary"
                  disabled={isBusy}
                  onClick={() => handleCopyToAll(schedule.day)}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copier à tous
                </Button>
              )
            }
          >
            <div className="space-y-2">
              {schedule.slots.map((slot, slotIndex) => (
                <div key={slotIndex} className="flex flex-wrap items-center gap-2">
                  <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <Input
                    type="time"
                    className="w-28"
                    value={slot.hour_from}
                    disabled={isBusy}
                    onChange={(e) => handleSlotChange(schedule.day, slotIndex, "hour_from", e.target.value)}
                  />
                  <span className="text-sm text-muted-foreground">à</span>
                  <Input
                    type="time"
                    className="w-28"
                    value={slot.hour_to}
                    disabled={isBusy}
                    onChange={(e) => handleSlotChange(schedule.day, slotIndex, "hour_to", e.target.value)}
                  />
                  {schedule.slots.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={isBusy}
                      onClick={() => handleRemoveSlot(schedule.day, slotIndex)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>
              ))}

              <Button
                variant="link"
                size="sm"
                className="h-auto gap-1 px-0 text-xs"
                disabled={isBusy}
                onClick={() => handleAddSlot(schedule.day)}
              >
                <Plus className="h-3.5 w-3.5" />
                Ajouter un créneau
              </Button>
            </div>
          </ChoiceCard>
        );
      })}

      <Button className="w-full sm:w-auto" onClick={handleSave} disabled={isBusy}>
        {isPersisting ? "Enregistrement..." : "Enregistrer"}
      </Button>
    </div>
  );
};
