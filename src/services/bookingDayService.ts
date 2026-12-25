import { apiClient, isApiHttpError, type WelloApiResponse } from "@/services/apiClient";
import type { BookingDetail, BookingLocation } from "@/services/reservationsService";

// Gestion des réservations d'une journée (API : ib-welloresto-api
// docs/reservation-backoffice.md) : journée complète, calendrier, plan de
// table, création et cycle de vie. Les refus de l'API portent un message en
// français (`message`), affiché tel quel : le toast générique est coupé.

export interface DayCustomer {
  customer_id: string;
  name: string;
  tel: string;
  email: string;
  /** Note interne de l'équipe, jamais vue par le client. */
  note: string;
  vip: boolean;
  /** Venues, absences et annulations passées dans l'établissement. */
  visits: number;
  no_shows: number;
  cancellations: number;
  /** Secondes Unix. */
  last_visit?: number;
}

export interface DayBooking {
  booking_id: string;
  booking_number: string;
  /** pending | confirmed | seated | completed | cancelled | denied | no_show */
  status: string;
  source: string;
  /** Secondes Unix (UTC). */
  booking_date_from: number;
  booking_date_to: number;
  party_size: number;
  comment: string;
  customer: DayCustomer;
  tables: BookingLocation[];
  needs_placement: boolean;
  guarantee_status?: string;
}

export interface DayService {
  id: string;
  /** Heures du restaurant, « HH:MM:SS ». */
  hour_from: string;
  hour_to: string;
  booking_capacity: number;
  first_booking_time?: string;
  last_booking_time?: string;
}

export interface BookingDay {
  /** AAAA-MM-JJ, date du restaurant. */
  date: string;
  timezone: string;
  table_mode: "covers" | "tables";
  services: DayService[];
  closed_location_ids: string[];
  /** Note de l'équipe et repère VIP enregistrables ; absent = non. */
  customer_profile?: boolean;
  bookings: DayBooking[];
}

export interface CalendarDay {
  date: string;
  services: number;
  capacity: number;
  bookings: number;
  covers: number;
  pending: number;
  needs_placement: number;
}

export interface TableChange {
  booking_id: string;
  location_ids: string[];
  /** Placement automatique remis en place par « Annuler ». */
  auto?: boolean;
}

export interface PlanChange {
  booking_id: string;
  from_location_ids: string[];
  to_location_ids: string[];
}

export interface AutoPlaceServiceResult {
  placed: number;
  moved: number;
  changes: PlanChange[];
  /** Réservations toujours sans table. */
  unplaced: string[];
  /** Ce qu'on gagnerait à déplacer des réservations déjà placées. */
  reorganize?: { placed: number; moved: number };
}

export interface BookingCustomerInput {
  customer_id?: string;
  customer_name?: string;
  customer_tel?: string;
  customer_email?: string;
}

export interface CreateBookingInput {
  /** Heure du restaurant, « AAAA-MM-JJ HH:MM:SS ». */
  start: string;
  end: string;
  partySize: number;
  comment?: string;
  locationIds?: string[];
  customer: BookingCustomerInput;
}

export interface RescheduleInput {
  start: string;
  end: string;
  partySize?: number;
  comment?: string;
  customer?: BookingCustomerInput;
  /** Absent : tables inchangées. */
  locationIds?: string[];
  /** Enregistrer malgré un créneau complet (l'établissement seulement). */
  force?: boolean;
}

export interface WaitlistEntry {
  id: string;
  party_size: number;
  customer_name: string;
  customer_phone: string;
  notes?: string | null;
  /** waiting | notified | seated | cancelled | expired */
  status: string;
  notified_at?: string | null;
  created_at: string;
}

const quiet = { suppressErrorToast: true } as const;
const BASE = "/bookings";
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

const errorBody = (error: unknown): Record<string, unknown> | undefined =>
  isApiHttpError(error) ? (error.responseBody as Record<string, unknown> | undefined) : undefined;

/** Code du refus (slot_unavailable, table_conflict, no_tables…). */
export const bookingErrorCode = (error: unknown): string | undefined => {
  const body = errorBody(error);
  const code = body?.status ?? body?.error;
  return typeof code === "string" ? code : undefined;
};

const ERROR_TEXTS: Record<string, string> = {
  slot_unavailable: "Ce créneau est complet ou en dehors des heures de réservation.",
  table_conflict: "Une de ces tables est déjà prise à cette heure.",
  waitlist_disabled: "La liste d'attente n'est pas activée dans les paramètres de réservation.",
};

/**
 * Message à afficher pour un refus. L'API ne met un texte en français que dans
 * les refus où « error » reprend le code ; les autres textes sont techniques.
 */
export const bookingErrorMessage = (error: unknown, fallback = "Une erreur est survenue. Réessayez dans un instant."): string => {
  const body = errorBody(error);
  const code = bookingErrorCode(error);
  if (typeof body?.message === "string" && body.message && code && body.error === code) return body.message;
  if (code && ERROR_TEXTS[code]) return ERROR_TEXTS[code];
  if (isApiHttpError(error) && error.status === 403) return "Vous n'avez pas les droits nécessaires pour cette action.";
  if (isApiHttpError(error) && error.status === 400) return "Cette action n'est plus possible. Actualisez la page.";
  return fallback;
};

const list = <T,>(value: T[] | null | undefined): T[] => (Array.isArray(value) ? value : []);

/** background : rafraîchissement automatique, sans barre de chargement. */
export const getBookingDay = async (date: string, background = false): Promise<BookingDay> => {
  const res = await apiClient.get<WelloApiResponse<BookingDay>>(`${BASE}/day?date=${encodeURIComponent(date)}`, {
    ...quiet,
    background,
  });
  const day = res.data;
  return {
    ...day,
    services: list(day.services),
    closed_location_ids: list(day.closed_location_ids),
    bookings: list(day.bookings).map((b) => ({ ...b, tables: list(b.tables) })),
  };
};

export const getBookingCalendar = async (from: string, to: string): Promise<CalendarDay[]> => {
  const res = await apiClient.get<WelloApiResponse<{ days?: CalendarDay[] }>>(
    `${BASE}/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
    quiet,
  );
  return list(res.data.days);
};

export const setServiceTables = async (changes: TableChange[]): Promise<void> => {
  await apiClient.put(`${BASE}/plan/tables`, { changes }, quiet);
};

export const autoPlaceService = async (req: {
  date: string;
  from?: string;
  to?: string;
  reorganize?: boolean;
}): Promise<AutoPlaceServiceResult> => {
  const res = await apiClient.post<WelloApiResponse<AutoPlaceServiceResult>>(`${BASE}/plan/auto-place`, req, quiet);
  return { ...res.data, changes: list(res.data.changes), unplaced: list(res.data.unplaced) };
};

export const createBooking = async (input: CreateBookingInput): Promise<BookingDetail> => {
  const res = await apiClient.post<WelloApiResponse<{ booking: BookingDetail }>>(
    `${BASE}/create`,
    {
      customer: input.customer,
      booking: {
        start_date: input.start,
        end_date: input.end,
        party_size: input.partySize,
        comment: input.comment ?? null,
        locations: (input.locationIds ?? []).map((id) => ({ location_id: id })),
      },
    },
    quiet,
  );
  return res.data.booking;
};

export const rescheduleBooking = async (bookingId: string, input: RescheduleInput): Promise<BookingDetail> => {
  const res = await apiClient.patch<WelloApiResponse<{ booking: BookingDetail }>>(
    `${one(bookingId)}/reschedule`,
    {
      booking_date_from: input.start,
      booking_date_to: input.end,
      party_size: input.partySize,
      comment: input.comment,
      customer: input.customer,
      location_ids: input.locationIds,
      force: input.force,
    },
    quiet,
  );
  return res.data.booking;
};

export const acceptDayBooking = async (bookingId: string): Promise<void> => {
  await apiClient.patch(`${one(bookingId)}/accept`, undefined, quiet);
};

export const denyDayBooking = async (bookingId: string, reasonId?: string): Promise<void> => {
  await apiClient.patch(`${one(bookingId)}/deny`, reasonId ? { deletion_reason_id: reasonId } : {}, quiet);
};

/** late : annulation tardive, les frais restent prélevables sur la carte. */
export const cancelBooking = async (bookingId: string, reasonId?: string, late = false): Promise<void> => {
  await apiClient.patch(
    `${one(bookingId)}/cancel`,
    { ...(reasonId ? { deletion_reason_id: reasonId } : {}), ...(late ? { late: true } : {}) },
    quiet,
  );
};

export const seatBooking = async (bookingId: string): Promise<void> => {
  await apiClient.patch(`${one(bookingId)}/seat`, undefined, quiet);
};

export const completeBooking = async (bookingId: string): Promise<void> => {
  await apiClient.patch(`${one(bookingId)}/complete`, undefined, quiet);
};

export const markNoShow = async (bookingId: string): Promise<void> => {
  await apiClient.patch(`${one(bookingId)}/no-show`, undefined, quiet);
};

export const updateBookingCustomerProfile = async (
  bookingId: string,
  profile: { note?: string; vip?: boolean },
): Promise<void> => {
  await apiClient.patch(`${one(bookingId)}/customer-profile`, profile, quiet);
};

export const listWaitlist = async (background = false): Promise<WaitlistEntry[]> => {
  const res = await apiClient.get<WelloApiResponse<{ waitlist?: WaitlistEntry[] }>>(`${BASE}/waitlist`, { ...quiet, background });
  return list(res.data.waitlist);
};

export const addToWaitlist = async (entry: {
  customer_name: string;
  customer_phone: string;
  party_size: number;
  notes?: string;
}): Promise<void> => {
  await apiClient.post(`${BASE}/waitlist`, entry, quiet);
};

export const seatWaitlistEntry = async (id: string): Promise<void> => {
  await apiClient.patch(`${BASE}/waitlist/${encodeURIComponent(id)}/seat`, undefined, quiet);
};

export const cancelWaitlistEntry = async (id: string): Promise<void> => {
  await apiClient.patch(`${BASE}/waitlist/${encodeURIComponent(id)}/cancel`, undefined, quiet);
};
