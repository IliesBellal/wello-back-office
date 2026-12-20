import { apiClient, withMock, logAPI, WelloApiResponse } from '@/services/apiClient';
import { Promotion, Availability, DiscountResponse, DiscountScheduleResponse, DayOfWeek, TimeSlot } from '@/types/promotions';
import { toUTCDateString } from '@/utils/apiDate';

// ════════════════════════════════════════════════════════════════════════════
// IMPORTANT: Day of Week Convention (ISO 8601 — comme l'API)
// ════════════════════════════════════════════════════════════════════════════
// day_of_week des créneaux (promotions et disponibilités) :
//   1 = Monday (Lundi) … 6 = Saturday (Samedi), 7 = Sunday (Dimanche)
//
// C'est la convention de l'API et de toutes les évaluations (pricing, borne,
// scannorder). L'ancienne convention JS (0 = dimanche) envoyait les créneaux
// du dimanche en 0 : jamais actifs pour une promotion, refusés pour une
// disponibilité. 0 reste lu comme dimanche (données antérieures à la
// migration API 159). Les heures sont des heures locales de l'établissement,
// sans conversion de fuseau ; créneau [début, fin[, fin 00:00 = minuit.
// ════════════════════════════════════════════════════════════════════════════

// ─── Types for API Responses ──────────────────────────────────────────────────

interface AvailabilityApiResponse {
  availability_id: string;
  name: string;
  unavailable_message?: string; // Unavailability message for customers (max 30 chars)
  available: number | boolean;
  creation_date?: string;
  update_date?: string;
  product_ids: string[] | null;
  schedules: Array<{
    schedule_id: string;
    availability_id: string;
    day_of_week: number; // 0=Sunday, 1=Monday, ..., 6=Saturday
    start_time: string; // HH:MM:SS format
    end_time: string;   // HH:MM:SS format
    creation_date?: string;
    update_date?: string;
  }> | null;
}

// ─── Mapping Functions ────────────────────────────────────────────────────────

/**
 * Convert HH:MM:SS to HH:MM (truncate seconds)
 */
function timeToDisplayFormat(time: string): string {
  return time.substring(0, 5); // "HH:MM:SS" -> "HH:MM"
}

/**
 * Map API AvailabilityApiResponse to internal Availability type
 */
function mapAvailabilityResponseToAvailability(availability: AvailabilityApiResponse): Availability {
  // Transform schedules to time_slots
  const time_slots: TimeSlot[] = (availability.schedules ?? [])
    .map(s => ({
      day: dayOfWeekNumberToString(s.day_of_week),
      start_time: timeToDisplayFormat(s.start_time),
      end_time: timeToDisplayFormat(s.end_time),
    }));

  return {
    id: availability.availability_id,
    name: availability.name,
    unavailable_message: availability.unavailable_message,
    time_slots: time_slots.length > 0 ? time_slots : undefined,
    active: availability.available ? true : false,
    product_ids: availability.product_ids && availability.product_ids.length > 0 ? availability.product_ids : undefined,
  };
}

/**
 * Convert day of week number to DayOfWeek string.
 * Convention ISO de l'API et de toutes les évaluations (pricing, borne,
 * scannorder) : 1 = lundi, ..., 7 = dimanche. 0 est encore lu comme dimanche
 * (créneaux enregistrés avant la migration 159) ; un 7 s'affichait en lundi.
 */
function dayOfWeekNumberToString(dayNum: number): DayOfWeek {
  const days: DayOfWeek[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return days[dayNum % 7] ?? 'monday';
}

/**
 * Convert DayOfWeek string to day of week number — convention ISO
 * (1 = lundi, ..., 7 = dimanche). Le dimanche était envoyé en 0 : jamais
 * actif pour une promotion, refusé pour une disponibilité.
 */
function stringToDayOfWeekNumber(day: DayOfWeek): number {
  const mapping: Record<DayOfWeek, number> = {
    sunday: 7,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  return mapping[day] ?? 1;
}

/**
 * Map API DiscountResponse to internal Promotion type
 */
function mapDiscountResponseToPromotion(discount: DiscountResponse): Promotion {
  // Extract time slots from schedules (handle undefined)
  const time_slots: TimeSlot[] = (discount.schedules ?? [])
    .filter(s => s.enabled)
    .map(s => ({
      day: dayOfWeekNumberToString(s.day_of_week),
      start_time: s.available_from,
      end_time: s.available_to,
    }));

  // Extract product IDs (handle undefined)
  const product_ids = (discount.products ?? [])
    .filter(p => p.enabled)
    .map(p => p.product_id);

  // Extract product prices for NEWPRICE discounts
  const product_prices: Record<string, number> = {};
  (discount.products ?? [])
    .filter(p => p.enabled)
    .forEach(p => {
      if (p.new_price !== null && p.new_price !== undefined) {
        product_prices[p.product_id] = p.new_price;
      }
    });

  // Determine discount type from discount_unit
  const type = discount.discount_unit === 'PERCENTAGE' ? 'percentage' : 'fixed';

  return {
    id: discount.discount_id,
    name: discount.discount_name,
    description: discount.discount_desc,
    type,
    discount_unit: discount.discount_unit,
    value: discount.discount_value ?? 0,
    // Dates de calendrier (AAAA-MM-JJ) : l'API compare la date choisie (sa
    // date UTC en base) à la date locale de l'établissement, fin incluse.
    // Sans date de début saisie, l'API stocke l'année 1 (« depuis toujours ») :
    // rien à afficher.
    start_date: discount.valid_from && !discount.valid_from.startsWith('0001-') ? discount.valid_from.slice(0, 10) : undefined,
    end_date: discount.valid_to ? discount.valid_to.slice(0, 10) : undefined,
    no_end_date: !discount.valid_to,
    active: discount.available,
    time_slots: time_slots.length > 0 ? time_slots : undefined,
    product_ids: product_ids.length > 0 ? product_ids : undefined,
    product_prices: Object.keys(product_prices).length > 0 ? product_prices : undefined,
    order_type: discount.order_type,
    channels: discount.channels && discount.channels.length > 0 ? discount.channels : undefined,
    min_order_value: discount.min_order_value,
    min_order_unit: discount.min_order_unit,
    discounted_quantity: discount.discounted_quantity,
    is_cumulative: discount.is_cumulative,
    is_time_limited: discount.is_time_limited,
    available: discount.available,
    preferred_order: discount.preferred_order,
    creation_date: discount.creation_date,
    products: discount.products,
    schedules: discount.schedules,
  };
}

/**
 * Transform internal Promotion type to API payload format (Go struct CreateDiscountRequest)
 * Maps field names and converts types as needed
 */
export function transformPromotionForAPI(promo: Omit<Promotion, 'id'> | Partial<Omit<Promotion, 'id'>>) {
  const payload: Record<string, unknown> = {};

  // Map simple fields with camelCase
  if (promo.name !== undefined) payload.discount_name = promo.name;
  if (promo.description !== undefined) payload.discount_desc = promo.description;
  if (promo.preferred_order !== undefined) payload.preferred_order = promo.preferred_order;
  if (promo.code !== undefined) payload.discount_code = promo.code || null;
  if (promo.order_type !== undefined) payload.order_type = promo.order_type || null;
  // Canaux : liste vide ou les trois = tous les canaux (l'API range alors NULL).
  if (promo.channels !== undefined) payload.channels = promo.channels;
  if (promo.value !== undefined) payload.discount_value = promo.value;
  if (promo.discount_unit !== undefined) payload.discount_unit = promo.discount_unit;
  if (promo.start_date !== undefined) {
    payload.valid_from = promo.start_date ? toUTCDateString(promo.start_date) : null;
  }
  // « Sans limite » : valid_to null explicite, que l'API interprète comme
  // « retirer la date de fin » (auparavant ignoré : la date restait).
  if (promo.end_date !== undefined || promo.no_end_date !== undefined) {
    payload.valid_to = !promo.no_end_date && promo.end_date ? toUTCDateString(promo.end_date) : null;
  }
  // `??` (not `||`) matters here: 0 is a legitimate "no minimum" value and
  // must not be coerced to null, which the discounts table rejects
  // (min_order_value is NOT NULL DEFAULT 0 — an explicit null bypasses the default).
  if (promo.min_order_value !== undefined) payload.min_order_value = promo.min_order_value ?? null;
  if (promo.min_order_unit !== undefined) payload.min_order_unit = promo.min_order_unit || null;

  // Optional max discount fields (if they exist in Promotion type)
  const promoRecord = promo as Record<string, unknown>;
  if (promoRecord.max_discount_value !== undefined) {
    payload.max_discount_value = promoRecord.max_discount_value ?? null;
  }
  if (promoRecord.max_discount_unit !== undefined) {
    payload.max_discount_unit = promoRecord.max_discount_unit || null;
  }

  if (promo.discounted_quantity !== undefined) payload.discounted_quantity = promo.discounted_quantity;
  if (promo.is_cumulative !== undefined) payload.is_cumulative = promo.is_cumulative;
  if (promo.is_time_limited !== undefined) payload.is_time_limited = promo.is_time_limited;
  if (promo.active !== undefined) payload.available = promo.active;

  // Transform time_slots to schedules with day_of_week numbers. Une liste
  // vide est envoyée telle quelle (retire tous les créneaux) ; la restriction
  // horaire découle de la présence de créneaux — is_time_limited n'était
  // jamais renseigné, les créneaux saisis étaient ignorés par la caisse.
  if (promo.time_slots !== undefined) {
    payload.schedules = promo.time_slots.map(slot => {
      return {
        day_of_week: stringToDayOfWeekNumber(slot.day),
        available_from: slot.start_time, // HH:mm format
        available_to: slot.end_time,     // HH:mm format
      };
    });
    payload.is_time_limited = promo.time_slots.length > 0;
  }

  // Combine product_ids and product_prices into products array
  if (promo.product_ids && promo.product_ids.length > 0) {
    payload.products = promo.product_ids.map(productId => {
      const newPrice = promo.product_prices?.[productId];
      return {
        product_id: productId,
        // 0 € (produit offert) est un prix : seul un prix non saisi part à
        // null. `newPrice ? … : null` envoyait null pour 0, et l'API ne
        // remisait alors jamais le produit (aucun prix saisi pour NEWPRICE).
        new_price: newPrice != null ? Math.round(newPrice) : null, // cents
      };
    });
  }

  return payload;
}

/**
 * Transform internal Availability type to API payload format
 * Maps field names and converts types as needed
 */
function transformAvailabilityForAPI(avail: Omit<Availability, 'id'> | Partial<Omit<Availability, 'id'>>) {
  const payload: Record<string, unknown> = {};

  if (avail.name !== undefined) payload.name = avail.name;

  if (avail.unavailable_message !== undefined) payload.unavailable_message = avail.unavailable_message;

  // Transform time_slots to schedules with day_of_week numbers. Une liste vide
  // est envoyée ([]) : tous les créneaux retirés — elle était omise, l'API
  // gardait les anciens. time_slots absent (toggle actif) = inchangé.
  if (avail.time_slots !== undefined) {
    payload.schedules = (avail.time_slots ?? []).map(slot => {
      return {
        day_of_week: stringToDayOfWeekNumber(slot.day),
        start_time: slot.start_time,  // HH:mm format
        end_time: slot.end_time,      // HH:mm format
      };
    });
  }

  if (avail.active !== undefined) payload.available = avail.active;

  // Product IDs — [] = tous les produits retirés. null était envoyé et ignoré
  // par l'API : impossible de retirer le dernier produit (API :
  // docs/AVAILABILITIES_EMPTY_LISTS.md).
  if (avail.product_ids !== undefined) {
    payload.product_ids = avail.product_ids ?? [];
  }

  return payload;
}

// ─── Mock data ────────────────────────────────────────────────────────────────

const mockDiscountResponses: DiscountResponse[] = [
  {
    discount_id: '4',
    merchant_id: '2',
    discount_name: '2 pizzas pour 12€',
    discount_desc: 'Ajoutez 2 pizzas dans votre panier pour bénéficier de cette offre !',
    preferred_order: 0,
    order_type: 'IN TAKE_AWAY DELIVERY',
    discount_value: 1200, // 12€ in cents
    discount_unit: 'NEWPRICE',
    valid_from: '2026-04-19T11:42:20Z',
    valid_to: '2030-02-28T12:37:26Z',
    min_order_value: 2,
    min_order_unit: 'QUANTITY',
    discounted_quantity: 2,
    is_cumulative: true,
    is_time_limited: false,
    available: true,
    enabled: true,
    creation_date: '2023-06-27T12:10:32Z',
    products: [
      { id: 29, discount_id: 4, product_id: '67', new_price: 600, enabled: true },
      { id: 30, discount_id: 4, product_id: '68', new_price: 600, enabled: true },
      { id: 31, discount_id: 4, product_id: '69', new_price: 600, enabled: true },
    ],
    schedules: [
      { schedule_id: 16, discount_id: 4, day_of_week: 1, available_from: '08:45', available_to: '13:00', enabled: true },
      { schedule_id: 17, discount_id: 4, day_of_week: 2, available_from: '08:45', available_to: '13:00', enabled: true },
      { schedule_id: 18, discount_id: 4, day_of_week: 3, available_from: '08:45', available_to: '13:00', enabled: true },
      { schedule_id: 19, discount_id: 4, day_of_week: 4, available_from: '08:45', available_to: '13:00', enabled: true },
      { schedule_id: 20, discount_id: 4, day_of_week: 5, available_from: '08:45', available_to: '13:00', enabled: true },
    ],
  },
  {
    discount_id: '11',
    merchant_id: '2',
    discount_name: 'La 3ème pizza à 50%',
    discount_desc: 'Commandez 2 pizzas et bénéficiez de 50% de réduction sur la 3ème',
    preferred_order: 6,
    order_type: 'TAKE_AWAY',
    discount_value: 50,
    discount_unit: 'PERCENTAGE',
    valid_from: '2026-04-17T08:21:02Z',
    valid_to: '2030-12-31T23:59:59Z',
    min_order_value: 1,
    min_order_unit: 'QUANTITY',
    discounted_quantity: 1,
    is_cumulative: false,
    is_time_limited: false,
    available: true,
    enabled: true,
    creation_date: '2025-06-29T12:10:32Z',
    products: [
      { id: 303, discount_id: 11, product_id: '68', enabled: true },
    ],
    schedules: [],
  },
  {
    discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e',
    merchant_id: '2',
    discount_name: 'Happy Hour',
    discount_desc: 'zedsfgdf',
    preferred_order: 0,
    order_type: 'IN',
    discount_value: 25,
    discount_unit: 'PERCENTAGE',
    valid_from: '2026-04-23T00:00:00Z',
    valid_to: '2026-04-30T00:00:00Z',
    min_order_value: null,
    min_order_unit: 'EUR',
    discounted_quantity: 1,
    is_cumulative: true,
    is_time_limited: false,
    available: true,
    enabled: true,
    creation_date: '2026-04-19T13:44:28Z',
    products: [
      { id: 359, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, product_id: '67', enabled: true },
      { id: 360, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, product_id: '69', enabled: true },
      { id: 361, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, product_id: '68', enabled: true },
      { id: 362, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, product_id: '72', enabled: true },
      { id: 363, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, product_id: '73', enabled: true },
      { id: 364, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, product_id: '74', enabled: true },
    ],
    schedules: [
      { schedule_id: '71' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 2, available_from: '19:00', available_to: '22:30', enabled: true },
      { schedule_id: '72' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 3, available_from: '19:00', available_to: '22:30', enabled: true },
      { schedule_id: '73' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 4, available_from: '19:00', available_to: '22:30', enabled: true },
      { schedule_id: '74' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 5, available_from: '19:00', available_to: '22:30', enabled: true },
      { schedule_id: '75' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 6, available_from: '19:00', available_to: '22:30', enabled: true },
      { schedule_id: '76' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 0, available_from: '19:00', available_to: '22:30', enabled: true },
      { schedule_id: '77' as unknown as number, discount_id: 'discount-55b12e18-7f29-46c0-af83-5ea68fc4009e' as unknown as number, day_of_week: 1, available_from: '19:00', available_to: '22:30', enabled: true },
    ],
  },
];

const mockPromotions: Promotion[] = mockDiscountResponses.map(mapDiscountResponseToPromotion);

const mockAvailabilities: Availability[] = [
  {
    id: 'avail_1',
    name: 'Service du midi',
    unavailable_message: 'Fermé hors heures midi',
    time_slots: [
      { day: 'monday', start_time: '11:30', end_time: '14:30' },
      { day: 'tuesday', start_time: '11:30', end_time: '14:30' },
      { day: 'wednesday', start_time: '11:30', end_time: '14:30' },
      { day: 'thursday', start_time: '11:30', end_time: '14:30' },
      { day: 'friday', start_time: '11:30', end_time: '14:30' },
    ],
    active: true,
  },
  {
    id: 'avail_2',
    name: 'Service du soir',
    unavailable_message: 'Fermé hors heures soir',
    time_slots: [
      { day: 'monday', start_time: '18:30', end_time: '22:30' },
      { day: 'tuesday', start_time: '18:30', end_time: '22:30' },
      { day: 'wednesday', start_time: '18:30', end_time: '22:30' },
      { day: 'thursday', start_time: '18:30', end_time: '22:30' },
      { day: 'friday', start_time: '18:30', end_time: '22:30' },
      { day: 'saturday', start_time: '18:30', end_time: '22:30' },
    ],
    active: true,
  },
  {
    id: 'avail_3',
    name: 'Brunch du week-end',
    unavailable_message: 'W-end uniquement',
    time_slots: [
      { day: 'saturday', start_time: '10:00', end_time: '14:00' },
      { day: 'sunday', start_time: '10:00', end_time: '14:00' },
    ],
    active: false,
  },
];

// Ordre courant tel que le pricing l'évalue : preferred_order croissant. Tri
// stable, une égalité garde l'ordre de la liste reçue de l'API.
export const sortByApplicationOrder = (promotions: Promotion[]) =>
  [...promotions].sort((a, b) => (a.preferred_order ?? 0) - (b.preferred_order ?? 0));

// ─── Service ──────────────────────────────────────────────────────────────────

export const promotionsService = {
  // ── Promotions ──────────────────────────────────────────────────────────────

  async getPromotions(): Promise<Promotion[]> {
    logAPI('GET', '/menu/discounts/all');
    return withMock(
      () => [...mockPromotions],
      async () => {
        const response = await apiClient.get<WelloApiResponse<DiscountResponse[]>>('/menu/discounts/all');
        return (response.data ?? []).map(mapDiscountResponseToPromotion);
      }
    );
  },

  async createPromotion(data: Omit<Promotion, 'id'>): Promise<Promotion> {
    const payload = transformPromotionForAPI(data);
    logAPI('POST', '/menu/discounts', payload);
    return withMock(
      () => ({ ...data, id: `promo_${Date.now()}` }),
      async () => {
        const response = await apiClient.post<WelloApiResponse<DiscountResponse>>('/menu/discounts', payload);
        return mapDiscountResponseToPromotion(response.data);
      }
    );
  },

  async updatePromotion(id: string, data: Partial<Omit<Promotion, 'id'>>): Promise<Promotion> {
    const payload = transformPromotionForAPI(data);
    logAPI('PATCH', `/menu/discounts/${id}`, payload);
    return withMock(
      () => {
        const found = mockPromotions.find(p => p.id === id);
        return { ...found!, ...data };
      },
      async () => {
        const response = await apiClient.patch<WelloApiResponse<DiscountResponse>>(`/menu/discounts/${id}`, payload);
        return mapDiscountResponseToPromotion(response.data);
      }
    );
  },

  async deletePromotion(id: string): Promise<void> {
    logAPI('DELETE', `/menu/discounts/${id}`);
    return withMock(
      () => undefined,
      () => apiClient.delete<void>(`/menu/discounts/${id}`)
    );
  },

  /**
   * Ordre d'application : le pricing évalue les promotions par preferred_order
   * croissant. Rangs 1..n, distincts (des égalités laissaient l'API départager
   * sur l'identifiant). Pas d'endpoint de tri groupé : un PATCH par promotion
   * dont le rang change ; renvoie la liste dans le nouvel ordre.
   */
  async reorderPromotions(ordered: Promotion[]): Promise<Promotion[]> {
    return Promise.all(
      ordered.map((promo, index) => {
        const rank = index + 1;
        return promo.preferred_order === rank
          ? promo
          : promotionsService.updatePromotion(promo.id, { preferred_order: rank });
      })
    );
  },

  // ── Availabilities ──────────────────────────────────────────────────────────

  async getAvailabilities(): Promise<Availability[]> {
    logAPI('GET', '/menu/availabilities');
    return withMock(
      () => [...mockAvailabilities],
      async () => {
        const response = await apiClient.get<WelloApiResponse<{ availabilities: AvailabilityApiResponse[] }>>('/menu/availabilities');
        const availabilities = response.data?.availabilities ?? [];
        return availabilities.map(mapAvailabilityResponseToAvailability);
      }
    );
  },

  async createAvailability(data: Omit<Availability, 'id'>): Promise<Availability> {
    const payload = transformAvailabilityForAPI(data);
    logAPI('POST', '/menu/availabilities', payload);
    return withMock(
      () => ({ ...data, id: `avail_${Date.now()}` }),
      async () => {
        const response = await apiClient.post<WelloApiResponse<AvailabilityApiResponse>>('/menu/availabilities', payload);
        return mapAvailabilityResponseToAvailability(response.data);
      }
    );
  },

  async updateAvailability(id: string, data: Partial<Omit<Availability, 'id'>>): Promise<Availability> {
    const payload = transformAvailabilityForAPI(data);
    logAPI('PATCH', `/menu/availabilities/${id}`, payload);
    return withMock(
      () => {
        const found = mockAvailabilities.find(a => a.id === id);
        return { ...found!, ...data };
      },
      async () => {
        const response = await apiClient.patch<WelloApiResponse<AvailabilityApiResponse>>(`/menu/availabilities/${id}`, payload);
        return mapAvailabilityResponseToAvailability(response.data);
      }
    );
  },

  async deleteAvailability(id: string): Promise<void> {
    logAPI('DELETE', `/menu/availabilities/${id}`);
    return withMock(
      () => undefined,
      () => apiClient.delete<void>(`/menu/availabilities/${id}`)
    );
  },
};
