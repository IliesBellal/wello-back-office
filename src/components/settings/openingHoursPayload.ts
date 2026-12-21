import { HourOfOperation, HourOfOperationPayload } from "@/types/settings";

// Horaires d'ouverture : lecture des plages et construction des requêtes
// (OpeningHours.tsx). Les réglages de réservation n'y sont jamais modifiés.

// Réglages de réservation de la plage d'origine : jamais modifiés ici
// (Réservations › Paramètres › Créneaux), seulement reportés sur une plage
// créée à partir d'elle (autre jour d'une plage du lundi au vendredi,
// « Copier à tous », nouvelle plage après une autre).
export type BookingCarry = {
  booking_capacity: number;
  first_booking_time?: string | null;
  last_booking_time?: string | null;
  bookings_enabled: boolean;
};

export type Slot = {
  id?: string;
  hour_from: string;
  hour_to: string;
  booking?: BookingCarry;
};

export type DaySchedule = {
  day: number;
  enabled: boolean;
  slots: Slot[];
};

export const DAYS_OF_WEEK = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 7, label: "Dimanche" },
];

export const DEFAULT_VALID_FROM = "2020-01-01 00:00:00";

export const toInputTime = (value?: string | null): string => {
  if (!value) return "";
  return value.slice(0, 5);
};

export const toApiTime = (value: string): string => {
  if (!value) return "";
  return value.length === 5 ? `${value}:00` : value;
};

export const rangeDays = (from: number, to: number): number[] => {
  if (from < 1 || from > 7) return [];
  const last = to >= 1 && to <= 7 ? to : from;
  const days: number[] = [];
  for (let day = from; ; day = (day % 7) + 1) {
    days.push(day);
    if (day === last || days.length === 7) break;
  }
  return days;
};

export const buildDaySchedules = (hours: HourOfOperation[]): DaySchedule[] => {
  const byDay = new Map<number, Slot[]>();
  DAYS_OF_WEEK.forEach((day) => byDay.set(day.value, []));

  hours
    .filter((hour) => hour.enabled)
    .forEach((hour) => {
      const booking: BookingCarry = {
        booking_capacity: hour.booking_capacity ?? 0,
        first_booking_time: hour.first_booking_time ?? null,
        last_booking_time: hour.last_booking_time ?? null,
        bookings_enabled: hour.bookings_enabled !== false,
      };

      // Plage sur plusieurs jours, y compris en boucle (samedi → lundi).
      for (const day of rangeDays(hour.day_of_week_from, hour.day_of_week_to)) {
        const slots = byDay.get(day) ?? [];
        slots.push({
          // Only the range's first day keeps the record id, so editing or
          // removing a slot on another day never mutates/deletes the shared record.
          id: day === hour.day_of_week_from ? hour.id : undefined,
          hour_from: toInputTime(hour.hour_from),
          hour_to: toInputTime(hour.hour_to),
          booking,
        });
        byDay.set(day, slots);
      }
    });

  return DAYS_OF_WEEK.map((day) => {
    const slots = byDay.get(day.value) ?? [];
    return { day: day.value, enabled: slots.length > 0, slots };
  });
};

// Nouvelle plage : places reportées de la précédente du jour (les heures de
// première / dernière réservation, propres à une plage, ne le sont pas).
export const defaultSlot = (previous?: Slot): Slot => ({
  hour_from: previous ? previous.hour_to : "09:00",
  hour_to: "22:00",
  booking: previous?.booking
    ? { booking_capacity: previous.booking.booking_capacity, bookings_enabled: previous.booking.bookings_enabled }
    : undefined,
});

// Mise à jour : aucun réglage de réservation envoyé (l'API garde ceux de la
// plage). Création : ceux de la plage d'origine, s'il y en a une.
export const toPayload = (day: number, slot: Slot, forCreate: boolean): HourOfOperationPayload => {
  const payload: HourOfOperationPayload = {
    day_of_week_from: day,
    day_of_week_to: day,
    hour_from: toApiTime(slot.hour_from),
    hour_to: toApiTime(slot.hour_to),
    valid_from: DEFAULT_VALID_FROM,
    valid_to: null,
  };
  if (forCreate && slot.booking) {
    payload.booking_capacity = slot.booking.booking_capacity;
    payload.first_booking_time = slot.booking.first_booking_time ?? null;
    payload.last_booking_time = slot.booking.last_booking_time ?? null;
    if (!slot.booking.bookings_enabled) payload.bookings_enabled = false;
  }
  return payload;
};

