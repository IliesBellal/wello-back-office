export type MfaType = '' | 'email_sms';

export interface UserProfile {
  firstname: string;
  lastname: string;
  email: string;
  phone: string;
  birth_date?: string;
  address?: string;
  street?: string;
  city?: string;
  postal_code?: string;
  country?: string;
  lat?: number | null;
  lng?: number | null;
  avatar: string;
  email_verified?: boolean;
  phone_verified?: boolean;
  mfa_type?: MfaType;
  // Conseils et actualités de Wello Resto par e-mail : choisi à l'inscription,
  // modifiable dans Mon profil.
  accepts_marketing?: boolean;
}

export interface EstablishmentInfo {
  name: string;
  phone: string;
  website?: string;
  country_code?: string;
  siret: string;
  email?: string;
  address: string;
  street?: string;
  city?: string;
  postal_code?: string;
  country?: string;
  lat?: number | null;
  lng?: number | null;
  currency: string;
  primary_color: string;
  text_color: string;
  is_open: boolean;
  logo_url?: string;
  // Type d'établissement (codes de RESTAURATION_ARCHETYPES), choisi à
  // l'inscription. Vide si jamais renseigné ; l'API ignore un envoi vide.
  establishment_type?: string;
}

export interface EstablishmentTimings {
  wait_time_min: number;
  wait_time_max: number;
  auto_close_enabled: boolean;
  auto_close_delay: number;
}

export interface EstablishmentOrdering {
  paid_orders_only: boolean;
  concurrent_capacity: number;
  service_required: string;
  disable_low_stock: boolean;
  register_required: boolean;
  active_on_site: boolean;
  active_takeaway: boolean;
  active_delivery: boolean;
  upsell_enabled: boolean;
  covers_count_required: boolean;
  mobile_payment_enabled: boolean;
  unpaid_order_warning: boolean;
  production_display_mode: 'CLASSIC' | 'PRODUCT_FOCUS';
}

export interface EstablishmentScanOrder {
  active_delivery: boolean;
  active_takeaway: boolean;
  active_on_site: boolean;
  auto_accept_delivery: boolean;
  auto_accept_takeaway: boolean;
  allow_scheduled: boolean;
  max_schedule_days: number;
  enable_rating: boolean;
  /** Suites sur place : délai d'envoi automatique en minutes, 0 = réclamées depuis la caisse. */
  course_delay_minutes: number;
  /** Commande à table : une note créée par un QR imprimé est acceptée d'office (faux = « à accepter » en caisse). */
  auto_accept_table_printed: boolean;
  /** Commande à table : bouton « Appeler un serveur » sur le téléphone de la table. */
  waiter_call_enabled: boolean;
  /** Commande à table : bouton « Demander l'addition » sur le téléphone de la table. */
  bill_request_enabled: boolean;
}

export interface EstablishmentSecurity {
  pos_auto_lock_enabled: boolean;
  pos_auto_lock_delay_minutes: number;
}

export type DeliveryZoningType = '' | 'CARDINAL' | 'RADIAL' | 'GRID';

export interface EstablishmentDeliveryZone {
  zoning_type: DeliveryZoningType;
  cardinal_cone_count: number;
  cardinal_zone_ranges: string;
  radial_cone_count: number;
  radial_zone_ranges: string;
  grid_cell_size_km: number;
  grid_origin_lat: number | null;
  grid_origin_lng: number | null;
}

export interface CustomerFormRequirements {
  [fieldKey: string]: {
    dine_in: boolean;
    take_away: boolean;
    delivery: boolean;
  };
}

export interface HourOfOperation {
  id: string;
  day_of_week_from: number;
  day_of_week_to: number;
  hour_from: string;
  hour_to: string;
  booking_capacity: number;
  first_booking_time?: string | null;
  last_booking_time?: string | null;
  valid_from: string;
  valid_to?: string | null;
  enabled: boolean;
  // false : plage ouverte (commande, ScanNOrder…) qui n'accepte aucune
  // réservation. Absent (ancienne API) = true.
  bookings_enabled?: boolean;
}

// Les réglages de réservation (places, première / dernière heure,
// réservations acceptées) se règlent dans Réservations › Paramètres ›
// Créneaux. L'écran des horaires d'ouverture ne les envoie qu'à la création
// d'une plage, pour reporter ceux de la plage d'origine ; absents = inchangés.
export interface HourOfOperationPayload {
  day_of_week_from: number;
  day_of_week_to: number;
  hour_from: string;
  hour_to: string;
  booking_capacity?: number;
  first_booking_time?: string | null;
  last_booking_time?: string | null;
  bookings_enabled?: boolean;
  valid_from: string;
  valid_to?: string | null;
}

// Créneau de livraison ScanNOrder (GET/PUT /pos/settings/delivery_hours).
// Aucun créneau = livraison pendant toutes les heures d'ouverture.
// hour_to <= hour_from = le créneau se termine le lendemain (ex. 19:00 → 00:00).
export interface DeliveryHour {
  day_of_week: number; // 1 = lundi ... 7 = dimanche
  hour_from: string; // "HH:MM"
  hour_to: string; // "HH:MM"
}

// SMS envoyé au client quand le livreur part. Seul `enabled` est modifiable.
export interface DeliverySmsSettings {
  enabled: boolean;
  template: string;
  sender_name: string;
  premium: boolean; // livraison premium dans l'abonnement
  sms_unit_price?: number; // prix d'un SMS, en centimes
}

export interface VacationPeriod {
  id: string;
  label?: string | null;
  start_at: string;
  end_at: string;
  enabled: boolean;
}

export interface VacationPeriodPayload {
  label?: string | null;
  start_at: string;
  end_at: string;
}

export interface EstablishmentSettings {
  info: EstablishmentInfo;
  timings: EstablishmentTimings;
  ordering: EstablishmentOrdering;
  scan_order: EstablishmentScanOrder;
  security: EstablishmentSecurity;
  delivery_zone: EstablishmentDeliveryZone;
  hours_of_operations: HourOfOperation[];
  customer_form_requirements: CustomerFormRequirements | null;
}

export const DEFAULT_CUSTOMER_FORM_REQUIREMENTS: CustomerFormRequirements = {
  first_name: { dine_in: false, take_away: false, delivery: false },
  name: { dine_in: false, take_away: false, delivery: false },
  phone: { dine_in: false, take_away: false, delivery: false },
  postal_address: { dine_in: false, take_away: false, delivery: false },
  email: { dine_in: false, take_away: false, delivery: false },
};

export type FieldType = 'text' | 'email' | 'url' | 'tel' | 'number' | 'color' | 'switch' | 'select';

export interface FieldConfig {
  key: string;
  label: string;
  type: FieldType;
  group: string;
  placeholder?: string;
  /** Aide affichée sous le champ. */
  description?: string;
  min?: number;
  max?: number;
  readOnly?: boolean;
  options?: { value: string; label: string }[];
}
