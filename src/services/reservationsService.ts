import { apiClient, WelloApiResponse } from "@/services/apiClient";
import { unwrap, type ApiEnvelopeData } from "@/services/apiUnwrap";

export type ReservationStatus =
  | "pending"
  | "confirmed"
  | "seated"
  | "cancelled"
  | "denied"
  | string;

export type ReservationSource = "staff" | "web" | "telephone" | "site" | "google" | "walk-in" | string;

export interface Reservation {
  id: string;
  bookingId: string;
  bookingNumber: string;
  guestName: string;
  phone: string;
  reservedAt: number;
  partySize: number;
  tableName: string;
  status: ReservationStatus;
  source: ReservationSource;
}

export interface ReservationListMetadata {
  totalItems: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

export type ReservationSortField = "guest_name" | "reserved_at" | "party_size" | "status" | "source";
export type ReservationSortDirection = "asc" | "desc";

interface ReservationSortOptions {
  sortField: ReservationSortField;
  sortDir: ReservationSortDirection;
}

export interface ReservationListFilters {
  status?: string[];
  dateFrom?: string;
  dateTo?: string;
  partySize?: number;
  search?: string;
  source?: string;
  sortBy?: "booking_date_from" | "party_size" | "status" | "customer_name";
  sortDir?: ReservationSortDirection;
  page?: number;
  pageSize?: number;
}

interface ReservationListMetadataApi {
  total_items: number;
  total_pages: number;
  current_page: number;
  limit: number;
}

export interface BookingListItemApi {
  booking_id: string;
  booking_number: string;
  status: string;
  source: string;
  /** Secondes Unix (UTC) */
  booking_date_from: number;
  party_size: number;
  customer_name: string;
  customer_tel: string;
  assigned_tables: string[];
  /** Empreinte bancaire (absente sans empreinte). */
  guarantee_status?: string;
  /** Placement automatique par table : confirmée mais sans table, à placer par l'équipe. */
  needs_placement?: boolean;
}

export interface BookingLocation {
  booking_id: string;
  location_id: string;
  location_name: string;
  location_desc: string;
  /** "auto" : placée par le placement automatique ; "staff" : par l'équipe. */
  assigned_by?: string;
}

export interface BookingCustomer {
  customer_id?: string;
  customer_name: string;
  customer_tel?: string;
  customer_email?: string;
  customer_nb_orders?: number;
  customer_nb_bookings?: number;
}

export interface BookingDetail {
  booking_id: string;
  booking_number: string;
  status: string;
  sequence_number?: number;
  /** Secondes Unix (UTC) ; 0 = pas de fin enregistrée. */
  booking_date_from: number;
  booking_date_to: number;
  party_size: number;
  creation_date?: number;
  created_by?: string;
  comment?: string | null;
  locations: BookingLocation[];
  customer: BookingCustomer;
  /** Placement automatique par table : aucune table libre n'a pu être attribuée. */
  needs_placement?: boolean;
  /** Tables que proposerait le placement automatique (réservation sans table ou à placer). */
  suggested_location_ids?: string[];
  /** Tables de la réservation fermées à la réservation ce jour-là (placement de l'équipe gardé). */
  closed_location_ids?: string[];
}

export type TableMode = "covers" | "tables";

/** Le plan de salle permet-il le placement automatique par table ? */
export interface TableModeReadiness {
  ready: boolean;
  active_tables_with_seats: number;
  combinations: number;
  /** unavailable | no_tables | too_many_tables */
  reasons: string[];
}

export interface BookingSettings {
  enabled: boolean;
  code: string;
  auto_accept_reserve_bookings: boolean;
  slot_interval_minutes: number;
  default_booking_duration: number;
  reserve_maximum_party_size: number;
  reserve_minimum_party_size: number;
  last_booking_offset_minutes: number;
  min_booking_notice_minutes: number;
  max_booking_horizon_days: number;
  /** Plus de surréservation : toujours 0 (l'API ignore la valeur envoyée). */
  overbooking_percent: number;
  cancelable_by_customer: boolean;
  cancel_booking_limit_offset_hours: number;
  pending_expiration_hours: number;
  sms_enabled: boolean;
  email_enabled: boolean;
  waitlist_enabled: boolean;
  waitlist_max_size: number;
  waitlist_slot_expiry_minutes: number;
  duration_rules: BookingDurationRule[];
  capacity_warning: boolean;
  physical_capacity: number;
  /** "covers" (par défaut) : capacité en couverts ; "tables" : placement automatique par table. */
  table_mode?: TableMode;
  table_mode_readiness?: TableModeReadiness;
  /** Mode « tables » : places des tables, qui remplacent la capacité par plage. */
  table_seats?: number;
  /** best_fit (défaut) | avoid_joining | priority */
  table_fill_mode?: string;
  /** Seulement en réponse à l'activation : réservations à venir marquées « à placer ». */
  table_mode_activation?: { needs_placement: number };
}

export interface PutBookingSettingsRequest {
  enabled: boolean;
  code: string;
  auto_accept_reserve_bookings: boolean;
  slot_interval_minutes: number;
  default_booking_duration: number;
  reserve_maximum_party_size: number;
  reserve_minimum_party_size: number;
  last_booking_offset_minutes: number;
  min_booking_notice_minutes: number;
  max_booking_horizon_days: number;
  overbooking_percent: number;
  cancelable_by_customer: boolean;
  cancel_booking_limit_offset_hours: number;
  pending_expiration_hours: number;
  sms_enabled: boolean;
  email_enabled?: boolean;
  waitlist_enabled: boolean;
  waitlist_max_size: number;
  waitlist_slot_expiry_minutes: number;
  /** Absent : inchangé. */
  table_mode?: TableMode;
}

export interface BookingDurationRule {
  rule_id: string;
  min_party_size: number;
  max_party_size: number;
  duration_minutes: number;
  enabled: boolean;
}

export interface CreateDurationRuleRequest {
  min_party_size: number;
  max_party_size: number;
  duration_minutes: number;
}

export interface PatchDurationRuleRequest {
  min_party_size?: number;
  max_party_size?: number;
  duration_minutes?: number;
}

export interface BookingHour {
  id: string;
  day_of_week_from: number;
  day_of_week_to: number;
  hour_from: string;
  hour_to: string;
  booking_capacity?: number;
  first_booking_time?: string;
  last_booking_time?: string;
  valid_from?: string;
  valid_to?: string;
  enabled: boolean;
  // false : plage ouverte sans réservations. Absent (ancienne API) = true.
  bookings_enabled?: boolean;
}

// Réglages de réservation d'une plage d'ouverture existante
// (PUT /bookings/settings/hours). Les jours et heures d'ouverture ne se
// modifient que dans Établissement › Horaires d'ouvertures. Champ absent =
// inchangé ; heure "" = la réservation suit la plage d'ouverture.
export interface BookingHourPatch {
  id: string;
  booking_capacity?: number;
  first_booking_time?: string;
  last_booking_time?: string;
  bookings_enabled?: boolean;
}

export interface DenyBookingRequest {
  deletion_reason_id?: string;
}

export interface DeletionReason {
  deletion_reason_id: string;
  deletion_reason_type?: string | null;
  deletion_reason_object: string;
  deletion_reason_desc: string;
  label: string;
  requires_comment: boolean;
}

export interface AssignBookingLocationsRequest {
  locations: BookingLocation[];
}

export interface BookingAvailability {
  status: string;
  merchant?: Record<string, unknown>;
  locations: Array<Record<string, unknown>>;
  time_ranges: Array<Record<string, unknown>>;
  booking_slots: Array<Record<string, unknown>>;
  occupation_by_slot: Record<string, number>;
  requested_date: string;
  day_of_week: number;
}

export interface ReservationSettings {
  autoConfirmOnline: boolean;
  sendSmsReminders: boolean;
  sendEmailReminders: boolean;
  enableWaitlist: boolean;
  allowWalkInsOnFullService: boolean;
  collectDeposit: boolean;
  bookingWindowDays: number;
  maxPartySize: number;
  defaultDurationMinutes: number;
  slotIntervalMinutes: number;
  reminderLeadHours: number;
  depositAmount: number;
  welcomeNote: string;
}

export interface ReservationServiceWindow {
  id: string;
  label: string;
  firstBookingTime: string;
  lastBookingTime: string;
  maxCovers: number;
  channel: "all" | "online" | "manual";
  enabled: boolean;
}

export interface ReservationArea {
  id: string;
  name: string;
  capacity: number;
  turnDurationMinutes: number;
  enabled: boolean;
}

const BOOKINGS_BASE = "/bookings";

const mapSortFieldToApi = (field: ReservationSortField): ReservationListFilters["sortBy"] => {
  if (field === "guest_name") return "customer_name";
  if (field === "reserved_at") return "booking_date_from";
  return field;
};

const toQuery = (filters: ReservationListFilters = {}): string => {
  const params = new URLSearchParams();

  if (filters.status && filters.status.length > 0) {
    filters.status.forEach((status) => params.append("status", status));
  }

  if (filters.dateFrom) params.set("date_from", filters.dateFrom);
  if (filters.dateTo) params.set("date_to", filters.dateTo);
  if (typeof filters.partySize === "number") params.set("party_size", String(filters.partySize));
  if (filters.search) params.set("search", filters.search);
  if (filters.source) params.set("source", filters.source);
  if (filters.sortBy) params.set("sort_by", filters.sortBy);
  if (filters.sortDir) params.set("sort_dir", filters.sortDir);
  if (typeof filters.page === "number") params.set("page", String(filters.page));
  if (typeof filters.pageSize === "number") params.set("page_size", String(filters.pageSize));

  const query = params.toString();
  return query ? `?${query}` : "";
};

// Les routes /bookings répondent « 1 » ou « ok » selon les cas : les deux sont
// des succès (sans quoi la fiche et son historique ne s'ouvraient jamais).
const BOOKINGS_SUCCESS = ["1", "ok"];

const unwrapBookingsData = <T extends Record<string, unknown>>(
  response: WelloApiResponse<Record<string, unknown>>,
): T => {
  const rawData = response.data ?? {};
  const normalizedStatus = BOOKINGS_SUCCESS.includes(String(rawData.status)) ? "success" : rawData.status;

  return unwrap<T & ApiEnvelopeData>({
    ...response,
    data: {
      ...rawData,
      status: normalizedStatus,
    } as ApiEnvelopeData,
  }) as T;
};

const mapMetadata = (metadata?: Partial<ReservationListMetadataApi>): ReservationListMetadata => ({
  totalItems: metadata?.total_items ?? 0,
  totalPages: metadata?.total_pages ?? 1,
  currentPage: metadata?.current_page ?? 1,
  limit: metadata?.limit ?? 20,
});

const mapListItemToReservation = (item: BookingListItemApi): Reservation => ({
  id: item.booking_id,
  bookingId: item.booking_id,
  bookingNumber: item.booking_number,
  guestName: item.customer_name,
  phone: item.customer_tel,
  reservedAt: item.booking_date_from,
  partySize: item.party_size,
  tableName: item.assigned_tables.join(", "),
  status: item.status,
  source: item.source,
});

export const getReservationsList = async (
  page: number = 1,
  limit: number = 10,
  sort?: ReservationSortOptions,
): Promise<{ data: Reservation[]; metadata: ReservationListMetadata }> => {
  const filters: ReservationListFilters = {
    page,
    pageSize: limit,
    sortBy: sort ? mapSortFieldToApi(sort.sortField) : "booking_date_from",
    sortDir: sort?.sortDir ?? "desc",
  };

  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/${toQuery(filters)}`);
  const data = unwrapBookingsData<{ bookings?: BookingListItemApi[]; metadata?: ReservationListMetadataApi }>(response);

  const rows = Array.isArray(data.bookings) ? data.bookings.map(mapListItemToReservation) : [];
  return {
    data: rows,
    metadata: mapMetadata(data.metadata),
  };
};

export const listBookings = async (
  filters: ReservationListFilters,
): Promise<{ data: BookingListItemApi[]; metadata: ReservationListMetadata }> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/${toQuery(filters)}`);
  const data = unwrapBookingsData<{ bookings?: BookingListItemApi[]; metadata?: ReservationListMetadataApi }>(response);
  return {
    data: Array.isArray(data.bookings) ? data.bookings : [],
    metadata: mapMetadata(data.metadata),
  };
};

export const searchReservations = async (
  term: string,
  sort?: ReservationSortOptions,
): Promise<Reservation[]> => {
  const response = await listBookings({
    search: term,
    page: 1,
    pageSize: 100,
    sortBy: sort ? mapSortFieldToApi(sort.sortField) : "booking_date_from",
    sortDir: sort?.sortDir ?? "desc",
  });

  return response.data.map(mapListItemToReservation);
};

export const getBookingById = async (bookingId: string): Promise<BookingDetail> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/${bookingId}`);
  const data = unwrapBookingsData<{ booking: BookingDetail }>(response);
  return data.booking;
};

export const acceptBooking = async (bookingId: string): Promise<BookingDetail> => {
  const response = await apiClient.patch<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/${bookingId}/accept`);
  const data = unwrapBookingsData<{ booking: BookingDetail }>(response);
  return data.booking;
};

export const denyBooking = async (bookingId: string, payload: DenyBookingRequest = {}): Promise<BookingDetail> => {
  const response = await apiClient.patch<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/${bookingId}/deny`, payload);
  const data = unwrapBookingsData<{ booking: BookingDetail }>(response);
  return data.booking;
};

export const assignBookingLocations = async (
  bookingId: string,
  payload: AssignBookingLocationsRequest,
): Promise<BookingDetail> => {
  const response = await apiClient.patch<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/${bookingId}/locations`, payload);
  const data = unwrapBookingsData<{ booking: BookingDetail }>(response);
  return data.booking;
};

export const getBookingSettings = async (): Promise<BookingSettings> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings`);
  const data = unwrapBookingsData<Record<string, unknown>>(response);
  return ((data.settings as BookingSettings | undefined) ?? (data as unknown as BookingSettings));
};

export const putBookingSettings = async (payload: PutBookingSettingsRequest): Promise<BookingSettings> => {
  const response = await apiClient.put<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings`, payload);
  const data = unwrapBookingsData<Record<string, unknown>>(response);
  return ((data.settings as BookingSettings | undefined) ?? (data as unknown as BookingSettings));
};

/**
 * Change le mode de placement (« Placement automatique par table »). Le PUT des
 * réglages attend tous les réglages : ceux en cours sont renvoyés tels quels.
 * Refus de l'API (plan pas prêt) : message en français dans l'erreur, toast
 * générique coupé.
 */
export const putTableMode = async (current: BookingSettings, mode: TableMode): Promise<BookingSettings> => {
  const payload: PutBookingSettingsRequest = {
    enabled: current.enabled,
    code: current.code,
    auto_accept_reserve_bookings: current.auto_accept_reserve_bookings,
    slot_interval_minutes: current.slot_interval_minutes,
    default_booking_duration: current.default_booking_duration,
    reserve_maximum_party_size: current.reserve_maximum_party_size,
    reserve_minimum_party_size: current.reserve_minimum_party_size,
    last_booking_offset_minutes: current.last_booking_offset_minutes,
    min_booking_notice_minutes: current.min_booking_notice_minutes,
    max_booking_horizon_days: current.max_booking_horizon_days,
    overbooking_percent: current.overbooking_percent,
    cancelable_by_customer: current.cancelable_by_customer,
    cancel_booking_limit_offset_hours: current.cancel_booking_limit_offset_hours,
    pending_expiration_hours: current.pending_expiration_hours,
    sms_enabled: current.sms_enabled,
    email_enabled: current.email_enabled,
    waitlist_enabled: current.waitlist_enabled,
    waitlist_max_size: current.waitlist_max_size,
    waitlist_slot_expiry_minutes: current.waitlist_slot_expiry_minutes,
    table_mode: mode,
  };
  const response = await apiClient.put<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings`, payload, {
    suppressErrorToast: true,
  });
  const data = unwrapBookingsData<Record<string, unknown>>(response);
  return ((data.settings as BookingSettings | undefined) ?? (data as unknown as BookingSettings));
};

// ─── Placement par table : remplissage, priorité, fermetures (API §3 et §4) ───

export type TableFillMode = "best_fit" | "avoid_joining" | "priority";

export const putTableFillMode = async (current: BookingSettings, fill: TableFillMode): Promise<BookingSettings> => {
  const payload = {
    enabled: current.enabled,
    code: current.code,
    auto_accept_reserve_bookings: current.auto_accept_reserve_bookings,
    slot_interval_minutes: current.slot_interval_minutes,
    default_booking_duration: current.default_booking_duration,
    reserve_maximum_party_size: current.reserve_maximum_party_size,
    reserve_minimum_party_size: current.reserve_minimum_party_size,
    last_booking_offset_minutes: current.last_booking_offset_minutes,
    min_booking_notice_minutes: current.min_booking_notice_minutes,
    max_booking_horizon_days: current.max_booking_horizon_days,
    overbooking_percent: 0,
    cancelable_by_customer: current.cancelable_by_customer,
    cancel_booking_limit_offset_hours: current.cancel_booking_limit_offset_hours,
    pending_expiration_hours: current.pending_expiration_hours,
    sms_enabled: current.sms_enabled,
    email_enabled: current.email_enabled,
    waitlist_enabled: current.waitlist_enabled,
    waitlist_max_size: current.waitlist_max_size,
    waitlist_slot_expiry_minutes: current.waitlist_slot_expiry_minutes,
    table_fill_mode: fill,
  };
  const response = await apiClient.put<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings`, payload, {
    suppressErrorToast: true,
  });
  const data = unwrapBookingsData<Record<string, unknown>>(response);
  return ((data.settings as BookingSettings | undefined) ?? (data as unknown as BookingSettings));
};

export interface PriorityTable {
  location_id: string;
  location_name: string;
  seats: number;
  walk_in_only: boolean;
  /** 0 = aucun minimum. */
  booking_min_covers: number;
}

export interface PriorityFloor {
  floor_id: string;
  name: string;
  tables: PriorityTable[];
}

export interface TablePriority {
  table_fill_mode?: TableFillMode;
  floors: PriorityFloor[];
}

export const getTablePriority = async (): Promise<TablePriority> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/table-priority`);
  const data = unwrapBookingsData<Record<string, unknown>>(response) as unknown as TablePriority;
  return { ...data, floors: Array.isArray(data.floors) ? data.floors : [] };
};

export const putTablePriority = async (floors: PriorityFloor[]): Promise<TablePriority> => {
  const response = await apiClient.put<WelloApiResponse<Record<string, unknown>>>(
    `${BOOKINGS_BASE}/settings/table-priority`,
    { floors },
    { suppressErrorToast: true },
  );
  const data = unwrapBookingsData<Record<string, unknown>>(response) as unknown as TablePriority;
  return { ...data, floors: Array.isArray(data.floors) ? data.floors : [] };
};

export interface BookingClosure {
  id: string;
  floor_id?: string;
  location_id?: string;
  /** Nom de la salle ou de la table. */
  name: string;
  /** AAAA-MM-JJ, date locale, comprise. */
  starts_on: string;
  /** Absente : sans limite. */
  ends_on?: string;
  yearly: boolean;
  label?: string;
  source: string;
  created_by_name?: string;
  created_at: string;
}

export interface CreateBookingClosureRequest {
  floor_id?: string;
  location_id?: string;
  scope?: "today" | "open_ended";
  starts_on?: string;
  ends_on?: string | null;
  yearly?: boolean;
  label?: string;
}

export interface BookingClosureResult {
  closure: BookingClosure;
  effects: { replaced: string[]; needs_placement: string[]; staff_kept: string[] };
}

export const listBookingClosures = async (): Promise<BookingClosure[]> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/closures`);
  const data = unwrapBookingsData<{ closures?: BookingClosure[] }>(response);
  return Array.isArray(data.closures) ? data.closures : [];
};

export const createBookingClosure = async (req: CreateBookingClosureRequest): Promise<BookingClosureResult> => {
  const response = await apiClient.post<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/closures`, req, {
    suppressErrorToast: true,
  });
  return unwrapBookingsData<Record<string, unknown>>(response) as unknown as BookingClosureResult;
};

export const deleteBookingClosure = async (id: string): Promise<BookingClosureResult> => {
  const response = await apiClient.delete<WelloApiResponse<Record<string, unknown>>>(
    `${BOOKINGS_BASE}/closures/${encodeURIComponent(id)}`,
    { suppressErrorToast: true },
  );
  return unwrapBookingsData<Record<string, unknown>>(response) as unknown as BookingClosureResult;
};

export interface AutoPlaceResult {
  booking: BookingDetail;
  placed: boolean;
  needs_placement: boolean;
  /** Réservations déplacées pour faire de la place. */
  moved: number;
}

export const autoPlaceBooking = async (bookingId: string): Promise<AutoPlaceResult> => {
  const response = await apiClient.post<WelloApiResponse<Record<string, unknown>>>(
    `${BOOKINGS_BASE}/${encodeURIComponent(bookingId)}/auto-place`,
    {},
    { suppressErrorToast: true },
  );
  return unwrapBookingsData<Record<string, unknown>>(response) as unknown as AutoPlaceResult;
};

export const listBookingDurationRules = async (): Promise<BookingDurationRule[]> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/duration-rules`);
  const data = unwrapBookingsData<{ rules?: BookingDurationRule[] }>(response);
  return Array.isArray(data.rules) ? data.rules : [];
};

export const createBookingDurationRule = async (payload: CreateDurationRuleRequest): Promise<BookingDurationRule> => {
  const response = await apiClient.post<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/duration-rules`, payload);
  const data = unwrapBookingsData<{ rule: BookingDurationRule }>(response);
  return data.rule;
};

export const patchBookingDurationRule = async (
  ruleId: string,
  payload: PatchDurationRuleRequest,
): Promise<BookingDurationRule> => {
  const response = await apiClient.patch<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/duration-rules/${ruleId}`, payload);
  const data = unwrapBookingsData<{ rule: BookingDurationRule }>(response);
  return data.rule;
};

export const deleteBookingDurationRule = async (ruleId: string): Promise<void> => {
  await apiClient.delete<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/duration-rules/${ruleId}`);
};

export const getBookingHours = async (): Promise<BookingHour[]> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/hours`);
  const data = unwrapBookingsData<{ hours?: BookingHour[] }>(response);
  return Array.isArray(data.hours) ? data.hours : [];
};

// Réservations à venir dont l'heure d'arrivée ne tombe plus dans aucune plage
// d'ouverture (GET /bookings/settings/hours/outside), signalées après un
// changement d'horaires. start : heure locale "AAAA-MM-JJ HH:MM".
export interface OutsideOpeningBooking {
  booking_id: string;
  booking_number: string;
  start: string;
  party_size: number;
  customer_name: string;
  status: string;
}

export interface OutsideOpeningResult {
  bookings: OutsideOpeningBooking[];
  truncated: boolean;
}

export const getBookingsOutsideOpening = async (): Promise<OutsideOpeningResult> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/hours/outside`);
  const data = unwrapBookingsData<{ bookings?: OutsideOpeningBooking[]; truncated?: boolean }>(response);
  return {
    bookings: Array.isArray(data.bookings) ? data.bookings : [],
    truncated: Boolean(data.truncated),
  };
};

export const putBookingHours = async (hours: BookingHourPatch[]): Promise<BookingHour[]> => {
  const response = await apiClient.put<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/settings/hours`, { hours });
  const data = unwrapBookingsData<{ hours?: BookingHour[] }>(response);
  return Array.isArray(data.hours) ? data.hours : [];
};

export const getBookingAvailability = async (date: string): Promise<BookingAvailability> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(`${BOOKINGS_BASE}/availability/${date}`);
  // La réponse est l'objet lui-même (pas de « data » imbriqué) : lue de travers,
  // la fiche ne proposait que les tables déjà attribuées.
  return unwrapBookingsData<Record<string, unknown>>(response) as unknown as BookingAvailability;
};

export const getDeletionReasonsForBookings = async (): Promise<DeletionReason[]> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>("/pos/deletion_reasons/bookings");
  const data = unwrapBookingsData<{ deletions_reasons?: DeletionReason[] }>(response);
  return Array.isArray(data.deletions_reasons) ? data.deletions_reasons : [];
};

const fromBookingSettingsToLegacy = (settings: BookingSettings): ReservationSettings => ({
  autoConfirmOnline: settings.auto_accept_reserve_bookings,
  sendSmsReminders: false,
  sendEmailReminders: true,
  enableWaitlist: false,
  allowWalkInsOnFullService: settings.overbooking_percent > 0,
  collectDeposit: false,
  bookingWindowDays: settings.max_booking_horizon_days,
  maxPartySize: settings.reserve_maximum_party_size,
  defaultDurationMinutes: settings.default_booking_duration,
  slotIntervalMinutes: settings.slot_interval_minutes,
  reminderLeadHours: settings.pending_expiration_hours,
  depositAmount: 0,
  welcomeNote: "",
});

export const getReservationSettings = async (): Promise<ReservationSettings> => {
  const settings = await getBookingSettings();
  return fromBookingSettingsToLegacy(settings);
};

export const updateReservationSettings = async (
  nextSettings: ReservationSettings,
): Promise<ReservationSettings> => {
  const current = await getBookingSettings();

  const payload: PutBookingSettingsRequest = {
    enabled: current.enabled,
    code: current.code,
    auto_accept_reserve_bookings: nextSettings.autoConfirmOnline,
    slot_interval_minutes: nextSettings.slotIntervalMinutes,
    default_booking_duration: nextSettings.defaultDurationMinutes,
    reserve_maximum_party_size: nextSettings.maxPartySize,
    reserve_minimum_party_size: current.reserve_minimum_party_size,
    last_booking_offset_minutes: current.last_booking_offset_minutes,
    min_booking_notice_minutes: current.min_booking_notice_minutes,
    max_booking_horizon_days: nextSettings.bookingWindowDays,
    overbooking_percent: current.overbooking_percent,
    cancelable_by_customer: current.cancelable_by_customer,
    cancel_booking_limit_offset_hours: current.cancel_booking_limit_offset_hours,
    pending_expiration_hours: Math.max(1, nextSettings.reminderLeadHours),
    sms_enabled: current.sms_enabled,
    waitlist_enabled: current.waitlist_enabled,
    waitlist_max_size: current.waitlist_max_size,
    waitlist_slot_expiry_minutes: current.waitlist_slot_expiry_minutes,
  };

  const updated = await putBookingSettings(payload);
  return fromBookingSettingsToLegacy(updated);
};

export const getReservationServiceWindows = async (): Promise<ReservationServiceWindow[]> => {
  const hours = await getBookingHours();

  return hours.map((hour) => ({
    id: hour.id,
    label: `Jour ${hour.day_of_week_from}`,
    firstBookingTime: hour.first_booking_time ?? hour.hour_from,
    lastBookingTime: hour.last_booking_time ?? hour.hour_to,
    maxCovers: hour.booking_capacity ?? 0,
    channel: "all",
    enabled: hour.enabled,
  }));
};

export const getReservationAreas = async (): Promise<ReservationArea[]> => {
  return [];
};
// Historique d'une réservation (GET /bookings/{booking_id}/history,
// ib-welloresto-api docs/reservation-tables-v2.md §2). Aucune donnée
// personnelle du client : identifiants et écarts seulement.
export interface BookingHistoryEvent {
  id: string;
  event_type: string;
  source?: string;
  actor_id?: string;
  actor_name?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export const getBookingHistory = async (bookingId: string): Promise<BookingHistoryEvent[]> => {
  const response = await apiClient.get<WelloApiResponse<Record<string, unknown>>>(
    `${BOOKINGS_BASE}/${encodeURIComponent(bookingId)}/history`
  );
  const data = unwrapBookingsData<{ events?: BookingHistoryEvent[] }>(response);
  return Array.isArray(data.events) ? data.events : [];
};
