import { apiClient, isApiHttpError, type WelloApiResponse } from "@/services/apiClient";

// Empreinte bancaire des réservations en ligne (API : ib-welloresto-api
// docs/reservation-empreinte.md §4 et §7). Les refus de l'API portent un code
// stable et un message en français (`data.message`), affichés tels quels : le
// toast générique est coupé (suppressErrorToast).

export type GuaranteeStripeStatus = "ready" | "not_connected" | "not_ready" | "unknown";

export interface GuaranteeSettings {
  guarantee_enabled: boolean;
  guarantee_amount_per_person_cents: number | null;
  guarantee_min_party_size: number;
  guarantee_free_cancellation_hours: number;
  stripe_status: GuaranteeStripeStatus;
  stripe_ready: boolean;
  /** Texte que verra un client, pour policy_preview_party_size couverts */
  policy_preview: string;
  policy_preview_party_size: number;
  tva_rate: number;
  tva_available: boolean;
  /** Délai jusqu'auquel le client peut annuler en ligne (réglage existant) */
  cancel_booking_limit_offset_hours: number;
  charge_window_days: number;
  /** Frais prélevés automatiquement après une absence ou une annulation tardive par le client */
  guarantee_auto_charge?: boolean;
  /** Délai du prélèvement automatique, en jours après la réservation */
  auto_charge_delay_days?: number;
}

export interface GuaranteeSettingsInput {
  guarantee_enabled: boolean;
  guarantee_amount_per_person_cents: number | null;
  guarantee_min_party_size: number;
  guarantee_free_cancellation_hours: number;
  guarantee_auto_charge: boolean;
}

export type GuaranteeStatus =
  | "awaiting"
  | "unavailable"
  | "active"
  | "charge_pending"
  | "charge_failed"
  | "requires_action"
  | "charged"
  | "released"
  | "expired"
  | "refunded"
  | "disputed";

export interface Guarantee {
  id: number;
  booking_id: string;
  status: GuaranteeStatus;
  amount_per_person_cents: number;
  party_size: number;
  free_cancellation_hours: number;
  policy_text: string;
  policy_accepted_at?: string;
  card_brand?: string;
  card_last4?: string;
  charged_amount_cents?: number;
  refunded_amount_cents: number;
  fee_order_id?: string;
  charge_deadline: string;
  released_at?: string;
  released_reason?: string;
  /** Le texte accepté par le client annonçait le prélèvement automatique */
  auto_charge?: boolean;
  created_at: string;
}

export interface GuaranteeAttempt {
  id: number;
  attempt_no: number;
  kind: "off_session" | "payment_link";
  amount_cents: number;
  fee_label: string;
  status: "pending" | "succeeded" | "failed" | "requires_action" | "canceled";
  decline_code?: string;
  error_message?: string;
  actor_user_id?: string;
  actor_source: string;
  fee_order_id?: string;
  created_at: string;
}

export interface GuaranteeHistoryItem {
  event_type: string;
  source?: string;
  actor?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface GuaranteeDetail {
  guarantee: Guarantee;
  /** « Visa •••• 4242 » */
  card?: string;
  booking_status: string;
  late_cancellation: boolean;
  /** Annuler maintenant serait une annulation tardive (carte enregistrée, délai gratuit dépassé) */
  cancel_would_be_late?: boolean;
  fee_label?: string;
  max_amount_cents: number;
  refundable_cents: number;
  can_charge: boolean;
  can_send_link: boolean;
  can_release: boolean;
  can_refund: boolean;
  /** Prélèvement automatique prévu ; « Libérer la carte » l'annule */
  auto_charge_at?: string;
  attempts: GuaranteeAttempt[];
  history: GuaranteeHistoryItem[];
}

export interface GuaranteeChargeResult {
  status: "charged" | "charge_pending" | "charge_failed" | "requires_action";
  message: string;
  decline_code?: string;
  fee_order_id?: string;
}

export interface GuaranteeToProcessItem {
  booking_id: string;
  booking_number: string;
  booking_status: string;
  late_cancellation: boolean;
  start_at: string;
  party_size: number;
  customer_name: string;
  guarantee_status: GuaranteeStatus;
  max_amount_cents: number;
  charge_deadline: string;
  card_brand?: string;
  card_last4?: string;
  /** Prélèvement automatique prévu */
  auto_charge_at?: string;
}

const SOURCE = "backoffice";
const quiet = { suppressErrorToast: true } as const;

/** Message à afficher pour un refus de l'API (ou un message générique). */
export const guaranteeErrorMessage = (error: unknown): string => {
  if (isApiHttpError(error)) {
    const body = error.responseBody as { message?: unknown } | undefined;
    if (typeof body?.message === "string" && body.message) return body.message;
    if (error.status === 403) return "Vous n'avez pas les droits nécessaires pour cette action.";
  }
  return "Une erreur est survenue. Réessayez dans un instant.";
};

/** Code du refus de l'API (ex. guarantee_not_found), s'il y en a un. */
export const guaranteeErrorCode = (error: unknown): string | undefined => {
  if (!isApiHttpError(error)) return undefined;
  const body = error.responseBody as { status?: unknown } | undefined;
  return typeof body?.status === "string" ? body.status : undefined;
};

const base = (bookingId: string) => `/bookings/${encodeURIComponent(bookingId)}/guarantee`;

export const bookingGuaranteeService = {
  getSettings: async (): Promise<GuaranteeSettings> => {
    const res = await apiClient.get<WelloApiResponse<GuaranteeSettings>>("/bookings/settings/guarantee", quiet);
    return res.data;
  },

  putSettings: async (input: GuaranteeSettingsInput): Promise<GuaranteeSettings> => {
    const res = await apiClient.put<WelloApiResponse<GuaranteeSettings>>("/bookings/settings/guarantee", input, quiet);
    return res.data;
  },

  /** Empreinte d'une réservation ; null si la réservation n'en a pas. */
  getDetail: async (bookingId: string): Promise<GuaranteeDetail | null> => {
    try {
      const res = await apiClient.get<WelloApiResponse<GuaranteeDetail>>(base(bookingId), quiet);
      return res.data;
    } catch (error) {
      if (guaranteeErrorCode(error) === "guarantee_not_found") return null;
      throw error;
    }
  },

  charge: async (bookingId: string, amountCents: number): Promise<GuaranteeChargeResult> => {
    const res = await apiClient.post<WelloApiResponse<GuaranteeChargeResult>>(
      `${base(bookingId)}/charge`,
      { amount_cents: amountCents, source: SOURCE },
      quiet,
    );
    return res.data;
  },

  /** Lien de paiement envoyé au client par e-mail. */
  sendPaymentLink: async (bookingId: string, amountCents: number): Promise<{ status: string; expires_at: string }> => {
    const res = await apiClient.post<WelloApiResponse<{ status: string; expires_at: string }>>(
      `${base(bookingId)}/payment-link`,
      { amount_cents: amountCents, channel: "email", source: SOURCE },
      quiet,
    );
    return res.data;
  },

  release: async (bookingId: string, reason?: string): Promise<GuaranteeDetail> => {
    const res = await apiClient.post<WelloApiResponse<GuaranteeDetail>>(
      `${base(bookingId)}/release`,
      { reason: reason ?? "", source: SOURCE },
      quiet,
    );
    return res.data;
  },

  refund: async (bookingId: string, amountCents: number, reason?: string): Promise<{ status: string }> => {
    const res = await apiClient.post<WelloApiResponse<{ status: string }>>(
      `${base(bookingId)}/refund`,
      { amount_cents: amountCents, reason: reason ?? "", source: SOURCE },
      quiet,
    );
    return res.data;
  },

  /** « Empreintes à traiter » : absences et annulations tardives à prélever. */
  listToProcess: async (): Promise<GuaranteeToProcessItem[]> => {
    const res = await apiClient.get<WelloApiResponse<GuaranteeToProcessItem[]>>(
      "/bookings/guarantees?filter=to_process",
      quiet,
    );
    return Array.isArray(res.data) ? res.data : [];
  },
};

/** Montant en centimes → « 20,00 € » */
export const formatCents = (cents: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

/** Saisie « 20 » ou « 20,50 » → centimes (null si invalide). */
export const parseEurosToCents = (value: string): number | null => {
  const normalized = value.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
};

export const GUARANTEE_STATUS_LABELS: Record<GuaranteeStatus, string> = {
  awaiting: "Carte en attente",
  unavailable: "Sans empreinte",
  active: "Carte enregistrée",
  charge_pending: "Prélèvement en cours",
  charge_failed: "Prélèvement refusé",
  requires_action: "Validation demandée",
  charged: "Prélevé",
  released: "Carte libérée",
  expired: "Délai dépassé",
  refunded: "Remboursé",
  disputed: "Contesté",
};
