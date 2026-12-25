/**
 * Logique pure d'une journée de réservations : heures du restaurant, services
 * (midi, soir), tri et compteurs. Aucune heure n'est lue dans le fuseau du
 * navigateur : un gérant en déplacement voit les heures de son restaurant.
 */
import type { BookingDay, DayBooking, DayService } from "@/services/bookingDayService";

// ─── Heures ───────────────────────────────────────────────

const partsCache = new Map<string, Intl.DateTimeFormat>();

const formatter = (timezone: string): Intl.DateTimeFormat => {
  let f = partsCache.get(timezone);
  if (!f) {
    const options: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    };
    try {
      f = new Intl.DateTimeFormat("en-CA", { ...options, timeZone: timezone });
    } catch {
      f = new Intl.DateTimeFormat("en-CA", options);
    }
    partsCache.set(timezone, f);
  }
  return f;
};

/** Date et heure du restaurant d'un instant (secondes Unix). */
export const wallClock = (seconds: number, timezone: string): { date: string; time: string } => {
  const parts: Record<string, string> = {};
  for (const p of formatter(timezone).formatToParts(new Date(seconds * 1000))) parts[p.type] = p.value;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

export const clock = (seconds: number, timezone: string): string => wallClock(seconds, timezone).time;

const toMinutes = (time: string): number => {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** « 90 » → « 01:30 » ; au-delà de minuit, l'heure du lendemain. */
export const minutesToClock = (minutes: number): string => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

const DAY_MS = 86_400_000;
const utcDay = (date: string): number => Date.parse(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number): string =>
  new Date(utcDay(date) + days * DAY_MS).toISOString().slice(0, 10);

/** 1 = lundi … 7 = dimanche. */
export const weekday = (date: string): number => new Date(utcDay(date)).getUTCDay() || 7;

/** Minutes depuis minuit du jour `date` (plus de 1440 après minuit). */
export const minutesOfDay = (seconds: number, date: string, timezone: string): number => {
  const local = wallClock(seconds, timezone);
  return toMinutes(local.time) + Math.round((utcDay(local.date) - utcDay(date)) / DAY_MS) * 1440;
};

/** Instant (secondes Unix) d'une heure du restaurant. */
export const secondsOf = (date: string, minutes: number, timezone: string): number => {
  const naive = Date.parse(`${date}T00:00:00Z`) / 1000 + minutes * 60;
  // Décalage du fuseau à cette date ; deux passes suffisent aux changements d'heure.
  let guess = naive;
  for (let i = 0; i < 2; i++) guess += naive - (Date.parse(`${date}T00:00:00Z`) / 1000 + minutesOfDay(guess, date, timezone) * 60);
  return guess;
};

/** Heure du restaurant attendue par l'API, d'après des minutes depuis minuit. */
export const apiDateTime = (date: string, minutes: number): string =>
  `${addDays(date, Math.floor(minutes / 1440))} ${minutesToClock(minutes)}:00`;

const longDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const longDateYear = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** « lundi 28 décembre ». */
export const dayLabel = (date: string, withYear = false): string =>
  (withYear ? longDateYear : longDate).format(new Date(utcDay(date)));

export const isIsoDay = (value: string | null | undefined): value is string =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(utcDay(value)));

export const durationLabel = (minutes: number): string => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
};

// ─── Statuts ──────────────────────────────────────────────

/** Occupe sa table et ses places. */
export const isActive = (b: Pick<DayBooking, "status">): boolean =>
  b.status === "pending" || b.status === "confirmed" || b.status === "seated";

/** Compte dans les couverts du service. */
export const isExpected = (b: Pick<DayBooking, "status">): boolean => isActive(b) || b.status === "completed";

/** Annulées et refusées : masquées par défaut. */
export const isClosed = (b: Pick<DayBooking, "status">): boolean => b.status === "cancelled" || b.status === "denied";

/** Confirmée et encore sans table. */
export const isUnplaced = (b: DayBooking): boolean => b.status === "confirmed" && b.tables.length === 0;

/** Modifiable par l'équipe (date, heure, couverts). */
export const isEditable = (b: Pick<DayBooking, "status">): boolean => b.status === "pending" || b.status === "confirmed";

// ─── Services ─────────────────────────────────────────────

export interface ServiceView {
  /** Position dans la journée : « 0 », « 1 »… */
  key: string;
  label: string;
  hours: string;
  capacity: number;
  /** Heures d'ouverture, en minutes depuis minuit. */
  open: number;
  close: number;
  /** Arrivées rattachées au service [from ; to[, en minutes. */
  from: number;
  to: number;
}

const serviceName = (open: number): string => (open < 11 * 60 ? "Matin" : open < 16 * 60 ? "Midi" : "Soir");

/**
 * Services du jour, dans l'ordre. Chaque réservation appartient à un seul
 * service : la limite entre deux services est au milieu de la coupure.
 */
export const servicesOf = (services: DayService[]): ServiceView[] => {
  const sorted = services
    .map((s) => {
      const open = toMinutes(s.hour_from);
      let close = toMinutes(s.hour_to);
      if (close <= open) close += 1440;
      return { capacity: s.booking_capacity, open, close };
    })
    .sort((a, b) => a.open - b.open);
  const names = sorted.map((s) => serviceName(s.open));
  const boundary = (i: number): number => Math.round((sorted[i].close + sorted[i + 1].open) / 2 / 15) * 15;
  return sorted.map((s, i) => ({
    key: String(i),
    label: names.filter((n) => n === names[i]).length > 1 ? `${names[i]} ${minutesToClock(s.open)}` : names[i],
    hours: `${minutesToClock(s.open)} – ${minutesToClock(s.close)}`,
    capacity: s.capacity,
    open: s.open,
    close: s.close,
    from: i === 0 ? 0 : boundary(i - 1),
    to: i === sorted.length - 1 ? 2880 : boundary(i),
  }));
};

export const ALL_DAY = "all";

export const inService = (b: DayBooking, service: ServiceView | null, day: Pick<BookingDay, "date" | "timezone">): boolean => {
  if (!service) return true;
  const m = minutesOfDay(b.booking_date_from, day.date, day.timezone);
  return m >= service.from && m < service.to;
};

/**
 * Service ouvert à l'arrivée sur la page : aujourd'hui, celui en cours ou le
 * prochain ; un autre jour, celui qui attend le plus de monde.
 */
export const defaultServiceKey = (day: BookingDay, nowSeconds: number): string => {
  const services = servicesOf(day.services);
  if (services.length < 2) return ALL_DAY;
  const now = minutesOfDay(nowSeconds, day.date, day.timezone);
  if (now >= 0 && now < 1440) {
    return (services.find((s) => now < s.close) ?? services[services.length - 1]).key;
  }
  let best = services[services.length - 1];
  let bestCovers = 0;
  for (const s of services) {
    const covers = summarize(day.bookings.filter((b) => inService(b, s, day))).covers;
    if (covers > bestCovers) {
      best = s;
      bestCovers = covers;
    }
  }
  return best.key;
};

/** Bornes « HH:MM » du service pour l'API ; vides = début ou fin de journée. */
export const serviceBounds = (service: ServiceView | null): { from?: string; to?: string } => ({
  ...(service && service.from > 0 ? { from: minutesToClock(service.from) } : {}),
  ...(service && service.to < 1440 ? { to: minutesToClock(service.to) } : {}),
});

// ─── Compteurs et regroupements ───────────────────────────

export interface DaySummary {
  bookings: number;
  covers: number;
  pending: number;
  unplaced: number;
  seatedCovers: number;
}

export const summarize = (bookings: DayBooking[]): DaySummary => {
  const out: DaySummary = { bookings: 0, covers: 0, pending: 0, unplaced: 0, seatedCovers: 0 };
  for (const b of bookings) {
    if (!isExpected(b)) continue;
    out.bookings++;
    out.covers += b.party_size;
    if (b.status === "pending") out.pending++;
    if (b.status === "seated") out.seatedCovers += b.party_size;
    if (isUnplaced(b)) out.unplaced++;
  }
  return out;
};

export interface TimeGroup {
  time: string;
  covers: number;
  bookings: DayBooking[];
}

/** Réservations par heure d'arrivée. */
export const groupByTime = (bookings: DayBooking[], timezone: string): TimeGroup[] => {
  const groups: TimeGroup[] = [];
  for (const b of [...bookings].sort((x, y) => x.booking_date_from - y.booking_date_from)) {
    const time = clock(b.booking_date_from, timezone);
    let group = groups[groups.length - 1];
    if (!group || group.time !== time) {
      group = { time, covers: 0, bookings: [] };
      groups.push(group);
    }
    group.bookings.push(b);
    if (isExpected(b)) group.covers += b.party_size;
  }
  return groups;
};

const fold = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Recherche sur le nom, le téléphone et le numéro. */
export const matchesSearch = (b: DayBooking, search: string): boolean => {
  const q = fold(search.trim());
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  const tel = b.customer.tel.replace(/\D/g, "");
  return (
    fold(b.customer.name).includes(q) ||
    fold(b.booking_number).includes(q) ||
    (digits.length >= 3 && (tel.includes(digits) || (digits.startsWith("0") && tel.includes(digits.slice(1)))))
  );
};

/** « Habitué · 6 visites », « 1re visite », « 2 absences ». */
export const customerHabits = (c: DayBooking["customer"]): string[] => {
  const out: string[] = [];
  out.push(c.visits === 0 ? "1re visite" : `${c.visits} visite${c.visits > 1 ? "s" : ""}`);
  if (c.no_shows > 0) out.push(`${c.no_shows} absence${c.no_shows > 1 ? "s" : ""}`);
  if (c.cancellations > 1) out.push(`${c.cancellations} annulations`);
  return out;
};
