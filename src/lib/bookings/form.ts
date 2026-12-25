/** Logique pure du formulaire de réservation (création et modification). */
import type { BookingDurationRule } from "@/services/reservationsService";
import { minutesToClock, servicesOf } from "./day";
import type { DayService } from "@/services/bookingDayService";

/** Durée prévue pour un groupe : la règle qui le couvre, sinon la durée habituelle. */
export const durationFor = (partySize: number, rules: BookingDurationRule[], fallback: number): number =>
  rules.find((r) => r.enabled !== false && partySize >= r.min_party_size && partySize <= r.max_party_size)?.duration_minutes ??
  (fallback > 0 ? fallback : 90);

export interface FormSlot {
  time: string;
  minutes: number;
  /** Places encore libres à cette heure. */
  remaining: number;
}

export interface SlotGroup {
  label: string;
  slots: FormSlot[];
}

interface ApiSlot {
  date_from?: unknown;
  remaining_capacity?: unknown;
}

const minutesOf = (time: string): number => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

/** Créneaux du jour par service. L'équipe voit aussi ceux qui sont complets. */
export const slotGroups = (slots: ApiSlot[], services: DayService[], date: string): SlotGroup[] => {
  const views = servicesOf(services);
  const groups = views.map((s) => ({ label: s.label, view: s, slots: [] as FormSlot[] }));
  const seen = new Set<string>();
  for (const s of slots) {
    const raw = String(s.date_from ?? "").replace("T", " ");
    if (raw.slice(0, 10) !== date) continue;
    const time = raw.slice(11, 16);
    if (!/^\d{2}:\d{2}$/.test(time) || seen.has(time)) continue;
    seen.add(time);
    const minutes = minutesOf(time);
    const group = groups.find((g) => minutes >= g.view.from && minutes < g.view.to);
    group?.slots.push({ time, minutes, remaining: Math.max(0, Number(s.remaining_capacity ?? 0)) });
  }
  return groups
    .map(({ label, slots: list }) => ({ label, slots: list.sort((a, b) => a.minutes - b.minutes) }))
    .filter((g) => g.slots.length > 0);
};

export const isTime = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export const DURATIONS = [45, 60, 75, 90, 105, 120, 135, 150, 180, 210, 240];

/** Durées proposées, celle de la réservation comprise. */
export const durationOptions = (current: number): number[] =>
  DURATIONS.includes(current) ? DURATIONS : [...DURATIONS, current].sort((a, b) => a - b);

export interface FormValues {
  name: string;
  tel: string;
  email: string;
  partySize: number;
  date: string;
  time: string;
}

/** Ce qui manque avant d'enregistrer ; vide = tout est bon. */
export const formErrors = (v: FormValues): Partial<Record<keyof FormValues, string>> => {
  const errors: Partial<Record<keyof FormValues, string>> = {};
  if (!v.name.trim()) errors.name = "Indiquez le nom du client.";
  if (v.tel.trim() && v.tel.replace(/\D/g, "").length < 8) errors.tel = "Ce numéro est incomplet.";
  if (v.email.trim() && !/^\S+@\S+\.\S+$/.test(v.email.trim())) errors.email = "Cette adresse e-mail n'est pas valide.";
  if (!Number.isInteger(v.partySize) || v.partySize < 1) errors.partySize = "Indiquez le nombre de couverts.";
  if (!isTime(v.time)) errors.time = "Choisissez une heure d'arrivée.";
  return errors;
};

export const timeToMinutes = (time: string): number => (isTime(time) ? minutesOf(time) : 0);

export const endLabel = (time: string, duration: number): string => minutesToClock(timeToMinutes(time) + duration);
